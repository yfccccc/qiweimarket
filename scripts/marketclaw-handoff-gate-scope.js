'use strict';
// Policy-owned exact scope for the same-image MarketClaw operations repair candidate.
// The registered list is reviewed data in the JSON profile; nothing here derives the allowed
// scope from the candidate itself. Registration is a review input, not an approval.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync, spawnSync } = require('node:child_process');
const profile = require('./marketclaw-handoff-gate-scope.json');

const FULL_SHA = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const AUTH_MODE_INCLUDE = '.next-auth-mode-acceptance/dev/types/**/*.ts';
// Nothing that reaches the application image, the deployment assets or the gates themselves may be in scope.
const FIXED_INPUTS = ['.dockerignore', '.github', 'Dockerfile', 'app', 'components', 'deployment', 'instrumentation.ts',
  'lib', 'next.config.mjs', 'package-lock.json', 'package.json', 'prisma', 'proxy.ts', 'public', 'scripts', 'tsconfig.json'];
const byPath = (left, right) => (left[1] < right[1] ? -1 : left[1] > right[1] ? 1 : 0);
const parseRows = text => text.split('\n').filter(Boolean).map(line => line.split('\t')).sort(byPath);
const blobId = text => crypto.createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex');

function verifyRegistration(selected = profile) {
  assert.equal(selected.version, 'v1.4.40-marketclaw-handoff-maintenance');
  for (const sha of [selected.baseline, selected.handoffBaseline, selected.application, selected.workflowBase, ...selected.lineage]) assert.match(sha, FULL_SHA);
  assert.equal(new Set(selected.lineage).size, selected.lineage.length, 'duplicate lineage commit');
  assert.equal(selected.lineage[0], selected.handoffBaseline, 'lineage must start at the handoff baseline');
  assert.equal(selected.lineage.at(-1), selected.application, 'lineage must end at the candidate');
  assert.ok(!selected.lineage.includes(selected.baseline), 'production baseline is the parent of the lineage, not a member');
  assert.deepEqual(selected.candidateSource.repositories, ['yfccccc/qiweimarket'], 'only the reviewed source repository is registered');
  assert.match(selected.candidateSource.ref, /^refs\/heads\/[A-Za-z0-9._/-]+$/);
  const paths = selected.files.map(row => row[1]);
  assert.equal(new Set(paths).size, paths.length, 'duplicate scope path');
  assert.deepEqual(selected.files, [...selected.files].sort(byPath), 'scope rows must be sorted');
  for (const [status, file] of selected.files) {
    assert.ok(status === 'A' || status === 'M', `only additions and modifications are registered: ${file}`);
    assert.ok(!/[?*\\]/.test(file) && !file.endsWith('/') && !file.startsWith('/') && !file.split('/').includes('..'), `exact files only: ${file}`);
    assert.ok(selected.changedRoots.some(prefix => file.startsWith(prefix)), `outside the registered documentation roots: ${file}`);
  }
  assert.deepEqual(selected.changedRoots, ['docs/acceptance/marketclaw-handoff-20261203/', 'docs/version-history/']);
  assert.deepEqual(selected.files.filter(row => row[0] === 'M'), [['M', 'docs/version-history/INDEX.md']], 'the only pre-existing production file in scope is the version index');
  for (const file of selected.handoffFiles) assert.ok(file.startsWith(selected.changedRoots[0]) && paths.includes(file), `handoff file outside scope: ${file}`);
  for (const row of selected.repairDelta) assert.ok(paths.includes(row[1]), `repair delta outside scope: ${row[1]}`);
  for (const name of FIXED_INPUTS) assert.ok(Object.hasOwn(selected.rootEntries, name), `fixed production input is not pinned: ${name}`);
  assert.ok(!Object.hasOwn(selected.rootEntries, 'docs'), 'docs is verified file by file, not as a fixed tree');
  for (const entry of Object.values(selected.rootEntries)) assert.match(entry, /^\d{6} (?:blob|tree) [0-9a-f]{40}$/);
  assert.equal(selected.rootEntries['tsconfig.json'], `100644 blob ${selected.typeCheck.originalBlob}`);
  const typed = paths.filter(file => /\.(?:[cm]?ts|tsx)$/.test(file));
  assert.deepEqual(selected.typeCheck.archived, typed, 'every TypeScript file in scope must be a registered archived copy');
  for (const file of typed) assert.ok(file.startsWith(`${selected.typeCheck.exclude}/`) && selected.handoffFiles.includes(file), `unregistered TypeScript: ${file}`);
  for (const key of ['script', 'transfer', 'regression']) assert.ok(paths.includes(selected.repair[key]), `repair ${key} is not in scope`);
  assert.equal(selected.repair.regressionTests, 102);
  for (const digest of [selected.filesDigest, selected.handoffDigest, ...Object.values(selected.repairDigests)]) assert.match(digest, SHA256);
  return selected;
}

function manifestDigest(git, rows, revision) {
  const hash = crypto.createHash('sha256');
  for (const [status, file] of rows) hash.update(`${status}\t${git(['rev-parse', `${revision}:${file}`])}\t${file}\n`);
  return hash.digest('hex');
}

function verifyWithGit(git, candidateSha, { typeOverlay = false } = {}) {
  verifyRegistration();
  assert.equal(candidateSha, profile.application, 'candidate must be the exact approved SHA');
  assert.equal(git(['rev-parse', 'HEAD']), candidateSha, 'candidate checkout HEAD mismatch');
  const branch = profile.candidateSource.ref.replace(/^refs\/heads\//, 'refs/remotes/origin/');
  assert.equal(git(['rev-parse', '--verify', `${branch}^{commit}`]), candidateSha, 'candidate must be the tip of the registered source ref');
  let parent = profile.baseline;
  for (const commit of profile.lineage) {
    assert.equal(git(['show', '-s', '--format=%P', commit]), parent, `lineage commit ${commit.slice(0, 8)} must have exactly its registered parent`);
    parent = commit;
  }
  const entries = Object.fromEntries(git(['ls-tree', candidateSha]).split('\n').filter(Boolean).map(line => line.split('\t').reverse()));
  assert.match(entries.docs || '', /^040000 tree [0-9a-f]{40}$/, 'docs tree missing');
  delete entries.docs;
  assert.deepEqual(entries, profile.rootEntries, 'production application, image, deployment and gate inputs must stay byte-identical');
  assert.deepEqual(parseRows(git(['diff', '--name-status', '--no-renames', profile.baseline, candidateSha])), profile.files,
    'candidate requires the exact reviewed file set; no additions, deletions or renames');
  assert.deepEqual(parseRows(git(['diff', '--name-status', '--no-renames', profile.baseline, profile.handoffBaseline])),
    profile.handoffFiles.map(file => ['A', file]), 'handoff baseline must add exactly its registered archive files');
  assert.deepEqual(parseRows(git(['diff', '--name-status', '--no-renames', profile.handoffBaseline, candidateSha])), profile.repairDelta,
    'repair commits may change only the registered repair files');
  assert.equal(manifestDigest(git, profile.handoffFiles.map(file => ['A', file]), profile.handoffBaseline), profile.handoffDigest, 'handoff baseline content mismatch');
  assert.equal(manifestDigest(git, profile.files, candidateSha), profile.filesDigest, 'candidate content mismatch');
  const status = git(['status', '--porcelain=v1', '--untracked-files=all']);
  assert.ok(status === '' || (typeOverlay && status === 'M tsconfig.json'), 'candidate checkout must remain clean');
  return { version: profile.version, baseline: profile.baseline, handoffBaseline: profile.handoffBaseline, candidateSha,
    files: profile.files.length, applicationChanged: false, status: 'PASS_SCOPE_ONLY' };
}

function assertSourceRepository(env = process.env) {
  if (env.GITHUB_ACTIONS !== 'true') return 'LOCAL_NOT_CHECKED';
  assert.ok(profile.candidateSource.repositories.includes(env.GITHUB_REPOSITORY), 'candidate source repository is not registered');
  return env.GITHUB_REPOSITORY;
}

const gitFor = root => args => execFileSync('git', args, { cwd: path.resolve(root), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sha256File = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function verifyCandidate(root, candidateSha = profile.application, options) {
  assertSourceRepository();
  const result = verifyWithGit(gitFor(root), candidateSha, options);
  assert.equal(sha256File(path.join(path.resolve(root), profile.repair.script)), profile.repairDigests.scriptSha256, 'repair script bytes mismatch');
  assert.equal(sha256File(path.join(path.resolve(root), profile.repair.transfer)), profile.repairDigests.transferSha256, 'repair transfer blocks mismatch');
  return result;
}

function runRegression(root, candidateSha) {
  verifyCandidate(root, candidateSha);
  const result = spawnSync('python3', ['-I', '-B', profile.repair.regression], { cwd: path.resolve(root), encoding: 'utf8' });
  assert.ifError(result.error);
  return { ...assertRegressionOutput(result.status, result.stderr), ...verifyCandidate(root, candidateSha) };
}

function assertRegressionOutput(status, stderr) {
  assert.equal(status, 0, `repair regression failed\n${String(stderr).slice(-2000)}`);
  const ran = /^Ran (\d+) tests? in /m.exec(stderr);
  assert.ok(ran, 'repair regression did not report a test count');
  assert.equal(Number(ran[1]), profile.repair.regressionTests, 'repair regression must run exactly the registered number of tests');
  assert.match(stderr, /^OK$/m, 'repair regression must end with a plain OK; skips or expected failures are not accepted');
  return { regressionTests: Number(ran[1]) };
}

// The five archived workspace copies are not application sources. The production tsconfig includes every
// *.ts file, so they are kept out of the type check by the exact one-line exclusion tested as 1f5153d.
// It is applied to the gate workspace only and removed again before the image build; it is never committed
// to the candidate and never reaches the Docker context (docs is already excluded there).
function typeOverlay(original) {
  assert.equal(blobId(original), profile.typeCheck.originalBlob, 'candidate tsconfig must be the production file');
  const anchor = '    "node_modules"\n  ]';
  assert.equal(original.split(anchor).length, 2, 'unexpected tsconfig exclude layout');
  const overlay = original.replace(anchor, `    "node_modules",\n    ${JSON.stringify(profile.typeCheck.exclude)}\n  ]`);
  assert.equal(blobId(overlay), profile.typeCheck.overlayBlob, 'type-check overlay must equal the reviewed one-line exclusion');
  const expected = JSON.parse(original);
  expected.exclude.push(profile.typeCheck.exclude);
  assert.deepEqual(JSON.parse(overlay), expected);
  return overlay;
}

function restoredTsconfig(original, current) {
  const expected = JSON.parse(original);
  expected.exclude.push(profile.typeCheck.exclude);
  const withAuthMode = structuredClone(expected);
  withAuthMode.include.push(AUTH_MODE_INCLUDE);
  let parsed;
  try { parsed = JSON.parse(current); } catch { assert.fail('only the exact reviewed type-check overlay may be restored'); }
  const matches = candidate => { try { assert.deepEqual(parsed, candidate); return true; } catch { return false; } };
  assert.ok(matches(expected) || matches(withAuthMode), 'only the exact reviewed type-check overlay may be restored');
  return original;
}

const rawTsconfig = (root, candidateSha) => execFileSync('git', ['show', `${candidateSha}:tsconfig.json`], { cwd: path.resolve(root), encoding: 'utf8' });

function applyTypeOverlay(root, candidateSha) {
  verifyCandidate(root, candidateSha);
  fs.writeFileSync(path.join(path.resolve(root), 'tsconfig.json'), typeOverlay(rawTsconfig(root, candidateSha)));
  return { ...verifyCandidate(root, candidateSha, { typeOverlay: true }), typeCheckExcluded: profile.typeCheck.archived.length };
}

function restoreTypes(root, candidateSha) {
  verifyCandidate(root, candidateSha, { typeOverlay: true });
  const file = path.join(path.resolve(root), 'tsconfig.json');
  const original = rawTsconfig(root, candidateSha);
  if (fs.readFileSync(file, 'utf8') !== original) fs.writeFileSync(file, restoredTsconfig(original, fs.readFileSync(file, 'utf8')));
  return verifyCandidate(root, candidateSha);
}

module.exports = { profile, FIXED_INPUTS, blobId, verifyRegistration, manifestDigest, verifyWithGit, assertSourceRepository, verifyCandidate,
  assertRegressionOutput, runRegression, typeOverlay, restoredTsconfig, applyTypeOverlay, restoreTypes };
if (require.main === module) {
  const modes = { '--regression': runRegression, '--exclude-archived-types': applyTypeOverlay, '--restore-types': restoreTypes };
  const mode = Object.hasOwn(modes, process.argv[2]) ? process.argv[2] : null;
  assert.equal(process.argv.length, mode ? 5 : 4,
    'usage: node marketclaw-handoff-gate-scope.js [--regression|--exclude-archived-types|--restore-types] <candidate-root> <candidate-sha>');
  console.log(JSON.stringify(mode ? modes[mode](process.argv[3], process.argv[4]) : verifyCandidate(process.argv[2], process.argv[3])));
}
