'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { spawnSync, execFileSync } = require('node:child_process');
const scope = require('./marketclaw-handoff-gate-scope');
const { profile, verifyRegistration, verifyWithGit, manifestDigest, assertSourceRepository, assertRegressionOutput, typeOverlay, restoredTsconfig, blobId } = scope;

const root = path.resolve(__dirname, '..');
const candidateRoot = path.resolve(process.env.HANDOFF_SCOPE_TEST_CANDIDATE_ROOT || process.cwd());
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const gate = read('.github/workflows/v1-release-gate.yml');
const ci = read('.github/workflows/v1-ci.yml');
const previous = file => execFileSync('git', ['show', `${profile.workflowBase}:${file}`], { cwd: root, encoding: 'utf8' }).replace(/\r\n/g, '\n');
const bash = process.platform === 'win32' ? path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Git/bin/bash.exe') : 'bash';

// Second, independent copy of the reviewed identities. A profile edit alone cannot move the gate.
const PRODUCTION = '5e21061809d6fa3991da13aae4f3cab24c148a9f';
const HANDOFF = '9b866e785aa7dc347ec6de4dc974166c8bd024d2';
const CANDIDATE = '96a23c50d3012b5282e0179e82ccd636c7bc7a9b';
const SOURCE_REF = 'refs/remotes/origin/codex/marketclaw-oom-livefix^{commit}';
const SUPERSEDED = ['16404f5bd5ba2d19f61ce29a46464f3d07bf13dd', 'b57b1e181341c4cca490dbd0602a2862d1dc214b',
  '61c09bf8258b772c47358d82e9e4f83bf8904c0b', 'fff26624f055c93c6c27384823d8c178e0006c85'];
const fakeBlob = (revision, file) => require('node:crypto').createHash('sha1').update(`${revision}:${file}`).digest('hex');

function fixture(overrides = {}, blobs = {}) {
  const values = {
    'rev-parse HEAD': CANDIDATE,
    [`rev-parse --verify ${SOURCE_REF}`]: CANDIDATE,
    [`ls-tree ${CANDIDATE}`]: [...Object.entries(profile.rootEntries).map(([name, meta]) => `${meta}\t${name}`), `040000 tree ${'d'.repeat(40)}\tdocs`].join('\n'),
    [`diff --name-status --no-renames ${PRODUCTION} ${CANDIDATE}`]: profile.files.map(row => row.join('\t')).join('\n'),
    [`diff --name-status --no-renames ${PRODUCTION} ${HANDOFF}`]: profile.handoffFiles.map(file => `A\t${file}`).join('\n'),
    [`diff --name-status --no-renames ${HANDOFF} ${CANDIDATE}`]: profile.repairDelta.map(row => row.join('\t')).join('\n'),
    'status --porcelain=v1 --untracked-files=all': '',
    ...Object.fromEntries(profile.lineage.map((commit, index) => [`show -s --format=%P ${commit}`, index ? profile.lineage[index - 1] : PRODUCTION])),
    ...overrides
  };
  return args => {
    const key = args.join(' ');
    if (Object.hasOwn(values, key)) return values[key];
    const blob = /^rev-parse ([0-9a-f]{40}):(.+)$/.exec(key);
    assert.ok(blob, `unexpected Git operation: ${key}`);
    return blobs[`${blob[1]}:${blob[2]}`] || fakeBlob(blob[1], blob[2]);
  };
}
// The registered digests bind real blob ids, so the synthetic fixture swaps in digests of its synthetic blobs.
function withFixtureDigests(run) {
  const saved = [profile.filesDigest, profile.handoffDigest];
  profile.filesDigest = manifestDigest(fixture(), profile.files, CANDIDATE);
  profile.handoffDigest = manifestDigest(fixture(), profile.handoffFiles.map(file => ['A', file]), HANDOFF);
  try { return run(); } finally { [profile.filesDigest, profile.handoffDigest] = saved; }
}
const rejects = (overrides, pattern, blobs) => withFixtureDigests(() => assert.throws(() => verifyWithGit(fixture(overrides, blobs), CANDIDATE), pattern));

test('registration pins production, handoff baseline, candidate, lineage, repair bytes and the reviewed file set', () => {
  verifyRegistration();
  assert.equal(profile.baseline, PRODUCTION);
  assert.equal(profile.handoffBaseline, HANDOFF);
  assert.equal(profile.application, CANDIDATE);
  assert.deepEqual(profile.lineage, [HANDOFF, ...SUPERSEDED, CANDIDATE]);
  assert.equal(profile.workflowBase, '45d3cd7dc0e59e42dc6fcaf2b072e8d36fc8fb4f');
  assert.equal(profile.workflowBranch, 'codex/marketclaw-handoff-gate');
  assert.deepEqual(profile.candidateSource, { repositories: ['yfccccc/qiweimarket'], ref: 'refs/heads/codex/marketclaw-oom-livefix' });
  assert.equal(profile.files.length, 47);
  assert.equal(profile.handoffFiles.length, 43);
  assert.equal(profile.repairDelta.length, 8);
  assert.equal(profile.repairDigests.scriptSha256, 'a1ba0400212631b36c216ede07292e22dd6b3f886eaf9a878be7087ae3574d10');
  assert.equal(profile.repairDigests.transferSha256, '87043e04e37e570cc01fdbb90bbbd8ef0221cbb301b3529a442009daf083e08f');
  assert.equal(profile.repair.regressionTests, 102);
  assert.equal(profile.typeCheck.archived.length, 5);
  assert.equal(profile.typeCheck.originalBlob, 'c4c5bbda2118ca201fe1aa8e27b1672c6a00bf60');
  assert.equal(profile.typeCheck.overlayBlob, '342a1c1341912cbdc8fdee7b01fe9219f47f19a6');
  for (const [, file] of profile.files) assert.match(file, /^docs\/(?:acceptance\/marketclaw-handoff-20261203|version-history)\//);
  assert.doesNotMatch(profile.kind, /APPROVED|PASS/i, 'registration never claims approval');
});

test('registration itself rejects wildcards, application paths, deletions, extra sources and unpinned inputs', () => {
  const mutate = change => { const copy = structuredClone(profile); change(copy); return copy; };
  for (const change of [
    p => { p.files.push(['A', 'docs/version-history/*.md']); },
    p => { p.files.push(['A', 'docs/version-history/../../app/page.tsx']); },
    p => { p.files.unshift(['A', 'app/api/health/route.ts']); },
    p => { p.files.push(['A', 'prisma/migrations/20991231000000_x/migration.sql']); },
    p => { p.files.push(['A', 'deployment/shared-host/compose.yml']); },
    p => { p.files.push(['A', 'scripts/marketclaw-handoff-gate-scope.js']); },
    p => { p.files.push(['A', '.github/workflows/v1-ci.yml']); },
    p => { p.files.push(['A', 'docs/version-history/zz-extra.ts']); },
    p => { p.files.push(p.files[0]); },
    p => { p.files.reverse(); },
    p => { p.files[0][0] = 'D'; },
    p => { p.files[0][0] = 'M'; },
    p => { p.candidateSource.repositories.push('someone/else'); },
    p => { p.candidateSource.repositories = ['yinuocheng123-cloud/qiweimarket']; },
    p => { p.candidateSource.ref = 'refs/heads/*'; },
    p => { p.application = CANDIDATE.slice(0, 12); },
    p => { p.lineage.pop(); },
    p => { p.lineage.splice(2, 1); p.lineage.push(p.lineage[1]); },
    p => { p.repair.regressionTests = 101; },
    p => { p.repair.script = 'scripts/start.js'; },
    p => { delete p.rootEntries.Dockerfile; },
    p => { delete p.rootEntries['tsconfig.json']; },
    p => { p.rootEntries['tsconfig.json'] = `100644 blob ${p.typeCheck.overlayBlob}`; },
    p => { p.rootEntries.docs = `040000 tree ${'0'.repeat(40)}`; },
    p => { p.typeCheck.archived.pop(); },
    p => { p.handoffFiles.push('docs/version-history/INDEX.md'); },
    p => { p.changedRoots.push('app/'); },
    p => { p.version = 'v1.4.40'; }
  ]) assert.throws(() => verifyRegistration(mutate(change)), { code: 'ERR_ASSERTION' });
});

test('exact candidate passes; every other SHA, including each superseded repair commit, is rejected', () => {
  withFixtureDigests(() => {
    const result = verifyWithGit(fixture(), CANDIDATE);
    assert.deepEqual([result.status, result.files, result.applicationChanged], ['PASS_SCOPE_ONLY', 47, false]);
    for (const sha of [CANDIDATE.slice(0, 7), '', PRODUCTION, HANDOFF, ...SUPERSEDED, profile.workflowBase, '0'.repeat(40),
      '1f5153d4df3cfb6aaa1fa4139bd176b7c8ed7022', CANDIDATE.toUpperCase()]) {
      assert.throws(() => verifyWithGit(fixture({ 'rev-parse HEAD': sha }), sha), /exact approved SHA/);
    }
  });
});

test('wrong checkout, a moved or foreign source ref, and any altered parent chain are rejected', () => {
  rejects({ 'rev-parse HEAD': HANDOFF }, /HEAD mismatch/);
  for (const tip of [HANDOFF, SUPERSEDED[3], '0'.repeat(40), '']) rejects({ [`rev-parse --verify ${SOURCE_REF}`]: tip }, /registered source ref/);
  profile.lineage.forEach((commit, index) => {
    const parent = index ? profile.lineage[index - 1] : PRODUCTION;
    for (const parents of ['', '0'.repeat(40), `${parent} ${profile.workflowBase}`, index ? PRODUCTION : HANDOFF]) {
      rejects({ [`show -s --format=%P ${commit}`]: parents }, /registered parent/);
    }
  });
});

test('any change to a production application, image, deployment or gate input is rejected', () => {
  const key = `ls-tree ${CANDIDATE}`;
  const rows = fixture()(['ls-tree', CANDIDATE]).split('\n');
  for (const name of scope.FIXED_INPUTS) {
    rejects({ [key]: rows.map(row => row.endsWith(`\t${name}`) ? row.replace(/[0-9a-f]{40}/, '0'.repeat(40)) : row).join('\n') }, /byte-identical/);
    rejects({ [key]: rows.filter(row => !row.endsWith(`\t${name}`)).join('\n') }, /byte-identical/);
  }
  // The tested 1f5153d tsconfig is a different application input: merging it into the candidate is refused.
  rejects({ [key]: rows.map(row => row.endsWith('\ttsconfig.json') ? `100644 blob ${profile.typeCheck.overlayBlob}\ttsconfig.json` : row).join('\n') }, /byte-identical/);
  rejects({ [key]: [...rows, `100644 blob ${'1'.repeat(40)}\t.env`].join('\n') }, /byte-identical/);
  rejects({ [key]: rows.map(row => row.endsWith('\tDockerfile') ? row.replace('100644', '100755') : row).join('\n') }, /byte-identical/);
  rejects({ [key]: rows.filter(row => !row.endsWith('\tdocs')).join('\n') }, /docs tree missing/);
});

test('extra, missing, deleted, renamed or re-typed files are rejected in all three registered comparisons', () => {
  const full = `diff --name-status --no-renames ${PRODUCTION} ${CANDIDATE}`;
  const rows = profile.files.map(row => row.join('\t'));
  for (const extra of ['A\tapp/api/health/route.ts', 'M\tlib/prisma.ts', 'A\tprisma/migrations/20991231000000_x/migration.sql', 'M\tDockerfile',
    'M\tpackage-lock.json', 'M\ttsconfig.json', 'M\t.github/workflows/v1-release-gate.yml', 'M\tdeployment/shared-host/compose.yml',
    'M\tscripts/start.js', 'A\t.env', 'D\tdocs/operations/MARKETCLAW_V1_RELEASE_STANDARD.md', 'A\tdocs/version-history/unreviewed.md',
    'A\tdocs/acceptance/marketclaw-handoff-20261203/workspaces/customer-loop-20261122/files/lib/extra.ts']) {
    rejects({ [full]: [...rows, extra].join('\n') }, /exact reviewed file set/);
  }
  rejects({ [full]: rows.slice(1).join('\n') }, /exact reviewed file set/);
  rejects({ [full]: rows.join('\n').replace(/^A\t/, 'M\t') }, /exact reviewed file set/);
  rejects({ [full]: rows.join('\n').replace('M\tdocs/version-history/INDEX.md', 'D\tdocs/version-history/INDEX.md') }, /exact reviewed file set/);
  rejects({ [full]: '' }, /exact reviewed file set/);
  const handoff = `diff --name-status --no-renames ${PRODUCTION} ${HANDOFF}`;
  const handoffRows = profile.handoffFiles.map(file => `A\t${file}`);
  for (const value of [handoffRows.slice(1).join('\n'), [...handoffRows, 'M\tpackage.json'].join('\n'), handoffRows.join('\n').replace(/^A/, 'M'), '']) {
    rejects({ [handoff]: value }, /handoff baseline must add exactly/);
  }
  const repair = `diff --name-status --no-renames ${HANDOFF} ${CANDIDATE}`;
  const repairRows = profile.repairDelta.map(row => row.join('\t'));
  for (const value of [repairRows.slice(1).join('\n'), [...repairRows, 'M\tapp/page.tsx'].join('\n'), '',
    [...repairRows, 'M\tdocs/acceptance/marketclaw-handoff-20261203/current-repair/readonly-1.sh'].join('\n')]) {
    rejects({ [repair]: value }, /only the registered repair files/);
  }
});

test('one changed blob anywhere in the handoff baseline or the candidate is rejected', () => {
  for (const [, file] of profile.files) rejects({}, /candidate content mismatch/, { [`${CANDIDATE}:${file}`]: '0'.repeat(40) });
  for (const file of profile.handoffFiles) rejects({}, /handoff baseline content mismatch/, { [`${HANDOFF}:${file}`]: '0'.repeat(40) });
});

test('dirty index, worktree or untracked files are rejected; the type-check overlay is tolerated only where requested', () => {
  for (const status of ['M tsconfig.json', `M ${profile.repair.script}`, 'M  package.json', '?? gate-policy.json', '?? handoff-candidate/',
    'M tsconfig.json\n?? x', 'D tsconfig.json', 'M next-env.d.ts']) {
    rejects({ 'status --porcelain=v1 --untracked-files=all': status }, /remain clean/);
  }
  withFixtureDigests(() => {
    const overlay = { 'status --porcelain=v1 --untracked-files=all': 'M tsconfig.json' };
    assert.equal(verifyWithGit(fixture(overlay), CANDIDATE, { typeOverlay: true }).status, 'PASS_SCOPE_ONLY');
    for (const status of ['M tsconfig.json\nM package.json', 'M package.json', '?? x', 'D tsconfig.json']) {
      assert.throws(() => verifyWithGit(fixture({ 'status --porcelain=v1 --untracked-files=all': status }), CANDIDATE, { typeOverlay: true }), /remain clean/);
    }
  });
});

test('only the registered source repository may run the gate on GitHub', () => {
  assert.equal(assertSourceRepository({}), 'LOCAL_NOT_CHECKED');
  assert.equal(assertSourceRepository({ GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'yfccccc/qiweimarket' }), 'yfccccc/qiweimarket');
  for (const repository of ['yinuocheng123-cloud/qiweimarket', 'yfccccc/other', 'YFCCCCC/qiweimarket', '', undefined]) {
    assert.throws(() => assertSourceRepository({ GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: repository }), /not registered/);
  }
});

test('the repair regression must pass with exactly 102 tests and no skips', () => {
  const ok = n => `${'.'.repeat(n)}\n----------------------------------------------------------------------\nRan ${n} tests in 0.812s\n\nOK\n`;
  assert.deepEqual(assertRegressionOutput(0, ok(102)), { regressionTests: 102 });
  assert.throws(() => assertRegressionOutput(1, ok(102)), /regression failed/);
  for (const count of [0, 43, 101, 103]) assert.throws(() => assertRegressionOutput(0, ok(count)), /exactly the registered number/);
  assert.throws(() => assertRegressionOutput(0, ok(102).replace('\nOK\n', '\nOK (skipped=1)\n')), /plain OK/);
  assert.throws(() => assertRegressionOutput(0, ok(102).replace('\nOK\n', '\nOK (expected failures=1)\n')), /plain OK/);
  assert.throws(() => assertRegressionOutput(0, ok(102).replace('\nOK\n', '\nFAILED (failures=1)\n')), /plain OK/);
  assert.throws(() => assertRegressionOutput(0, 'OK\n'), /did not report a test count/);
  assert.throws(() => assertRegressionOutput(0, ''), /did not report a test count/);
});

test('type-check overlay is exactly the tested one-line exclusion and only it can be restored', () => {
  const original = execFileSync('git', ['show', `${PRODUCTION}:tsconfig.json`], { cwd: root, encoding: 'utf8' });
  assert.equal(blobId(original), profile.typeCheck.originalBlob);
  const overlay = typeOverlay(original);
  assert.equal(blobId(overlay), '342a1c1341912cbdc8fdee7b01fe9219f47f19a6', 'overlay bytes equal the tsconfig blob of the separately tested build-fix commit');
  assert.equal(profile.typeCheck.overlaySource, '1f5153d4df3cfb6aaa1fa4139bd176b7c8ed7022');
  assert.deepEqual(overlay.split('\n').filter(line => !original.split('\n').includes(line)),
    ['    "node_modules",', '    "docs/acceptance/marketclaw-handoff-20261203/workspaces"']);
  assert.deepEqual(JSON.parse(overlay).compilerOptions, JSON.parse(original).compilerOptions);
  assert.deepEqual(JSON.parse(overlay).include, JSON.parse(original).include);
  for (const file of profile.typeCheck.archived) assert.ok(file.startsWith('docs/acceptance/marketclaw-handoff-20261203/workspaces/'));
  assert.throws(() => typeOverlay(overlay), /production file/);
  assert.throws(() => typeOverlay(original.replace('"strict": true', '"strict": false')), /production file/);

  assert.equal(restoredTsconfig(original, overlay), original);
  const withAuthMode = JSON.parse(overlay);
  withAuthMode.include.push('.next-auth-mode-acceptance/dev/types/**/*.ts');
  assert.equal(restoredTsconfig(original, JSON.stringify(withAuthMode, null, 2)), original);
  for (const change of [
    value => { value.compilerOptions.strict = false; },
    value => { value.compilerOptions.skipLibCheck = false; },
    value => { value.exclude.push('lib'); },
    value => { value.exclude = ['node_modules']; },
    value => { value.exclude = ['node_modules', 'docs']; },
    value => { value.exclude = ['node_modules', 'docs/acceptance/marketclaw-handoff-20261203']; },
    value => { value.exclude.reverse(); },
    value => { value.include.push('unapproved/**/*.ts'); },
    value => { value.include.shift(); },
    value => { value.include.push('.next-auth-mode-acceptance/dev/types/**/*.ts'); },
    value => { value.files = ['app/page.tsx']; },
    value => { delete value.compilerOptions.paths; }
  ]) {
    const value = structuredClone(withAuthMode); change(value);
    assert.throws(() => restoredTsconfig(original, JSON.stringify(value)), /only the exact reviewed type-check overlay/);
  }
  const authModeOnly = JSON.parse(original);
  authModeOnly.include.push('.next-auth-mode-acceptance/dev/types/**/*.ts');
  assert.throws(() => restoredTsconfig(original, JSON.stringify(authModeOnly)), /only the exact reviewed type-check overlay/);
  assert.throws(() => restoredTsconfig(original, '{'), /only the exact reviewed type-check overlay/);
});

// ---- real Git objects --------------------------------------------------------------------
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function scratchCandidate(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'handoff-gate-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const clone = path.join(directory, 'candidate');
  git(directory, 'clone', '--quiet', '--no-checkout', candidateRoot, clone);
  git(clone, 'update-ref', 'refs/remotes/origin/codex/marketclaw-oom-livefix', CANDIDATE);
  git(clone, 'checkout', '--quiet', '--detach', CANDIDATE);
  return clone;
}
const cli = (args, env = {}) => spawnSync(process.execPath, [path.join(__dirname, 'marketclaw-handoff-gate-scope.js'), ...args],
  { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '', ...env } });

test('real registered candidate: exact scope, repair bytes and 102 regressions pass and leave the checkout clean', t => {
  const clone = scratchCandidate(t);
  const verified = cli([clone, CANDIDATE]);
  assert.equal(verified.status, 0, verified.stderr);
  assert.equal(JSON.parse(verified.stdout).status, 'PASS_SCOPE_ONLY');
  const regression = cli(['--regression', clone, CANDIDATE]);
  assert.equal(regression.status, 0, regression.stderr);
  assert.equal(JSON.parse(regression.stdout).regressionTests, 102);
  assert.equal(git(clone, 'status', '--porcelain=v1', '--untracked-files=all', '--ignored'), '');
  assert.equal(git(clone, 'diff', '--name-only', PRODUCTION, CANDIDATE, '--', ...scope.FIXED_INPUTS), '', 'no production input differs');
  assert.equal(git(clone, 'rev-parse', `${CANDIDATE}:app`), profile.rootEntries.app.split(' ')[2]);
  assert.equal(git(clone, 'rev-parse', `${PRODUCTION}^{tree}:Dockerfile`), profile.rootEntries.Dockerfile.split(' ')[2]);
  for (const env of [{ GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'someone/else' }, { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: '' }]) {
    assert.match(cli([clone, CANDIDATE], env).stderr, /not registered/);
  }
  assert.equal(cli([clone, CANDIDATE], { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'yfccccc/qiweimarket' }).status, 0);
});

test('real checkout negatives: edits, new commits, moved source ref and unrelated changes are all refused', t => {
  const clone = scratchCandidate(t);
  const script = path.join(clone, profile.repair.script);
  const bytes = fs.readFileSync(script);
  fs.appendFileSync(script, '\n');
  assert.match(cli([clone, CANDIDATE]).stderr, /remain clean/);
  assert.match(cli(['--regression', clone, CANDIDATE]).stderr, /remain clean/);
  fs.writeFileSync(script, bytes);
  fs.writeFileSync(path.join(clone, 'app', '__unreviewed__.ts'), 'export {};\n');
  assert.match(cli([clone, CANDIDATE]).stderr, /remain clean/);
  fs.rmSync(path.join(clone, 'app', '__unreviewed__.ts'));
  assert.equal(cli([clone, CANDIDATE]).status, 0);

  git(clone, '-c', 'user.name=gate-test', '-c', 'user.email=gate-test@example.invalid', 'commit', '--quiet', '--allow-empty', '-m', 'unreviewed child');
  const child = git(clone, 'rev-parse', 'HEAD');
  assert.match(cli([clone, child]).stderr, /exact approved SHA/);
  assert.match(cli([clone, CANDIDATE]).stderr, /HEAD mismatch/);
  git(clone, 'checkout', '--quiet', '--detach', CANDIDATE);

  git(clone, 'update-ref', 'refs/remotes/origin/codex/marketclaw-oom-livefix', child);
  assert.match(cli([clone, CANDIDATE]).stderr, /registered source ref/);
  git(clone, 'update-ref', '-d', 'refs/remotes/origin/codex/marketclaw-oom-livefix');
  assert.notEqual(cli([clone, CANDIDATE]).status, 0, 'a candidate that is not on the registered ref is refused');
  git(clone, 'update-ref', 'refs/remotes/origin/codex/marketclaw-oom-livefix', CANDIDATE);

  for (const earlier of [HANDOFF, ...SUPERSEDED]) {
    git(clone, 'checkout', '--quiet', '--detach', earlier);
    assert.match(cli([clone, earlier]).stderr, /exact approved SHA/);
    assert.match(cli([clone, CANDIDATE]).stderr, /HEAD mismatch/);
  }
});

test('real checkout: overlay is written once, verified, and restored to the production bytes; anything else blocks the restore', t => {
  const clone = scratchCandidate(t);
  const tsconfig = path.join(clone, 'tsconfig.json');
  const original = fs.readFileSync(tsconfig, 'utf8');
  const applied = cli(['--exclude-archived-types', clone, CANDIDATE]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(JSON.parse(applied.stdout).typeCheckExcluded, 5);
  assert.equal(git(clone, 'hash-object', 'tsconfig.json'), profile.typeCheck.overlayBlob);
  assert.equal(git(clone, 'status', '--porcelain=v1', '--untracked-files=all'), 'M tsconfig.json');
  assert.match(cli([clone, CANDIDATE]).stderr, /remain clean/, 'the strict final check never accepts the overlay');
  assert.match(cli(['--exclude-archived-types', clone, CANDIDATE]).stderr, /remain clean/, 'the overlay cannot be stacked');

  const value = JSON.parse(fs.readFileSync(tsconfig, 'utf8'));
  value.compilerOptions.strict = false;
  fs.writeFileSync(tsconfig, JSON.stringify(value, null, 2));
  assert.match(cli(['--restore-types', clone, CANDIDATE]).stderr, /only the exact reviewed type-check overlay/);
  assert.notEqual(fs.readFileSync(tsconfig, 'utf8'), original, 'a refused restore writes nothing');

  value.compilerOptions.strict = true;
  value.include.push('.next-auth-mode-acceptance/dev/types/**/*.ts');
  fs.writeFileSync(tsconfig, JSON.stringify(value, null, 2));
  fs.writeFileSync(path.join(clone, 'next-env.d.ts'), `${fs.readFileSync(path.join(clone, 'next-env.d.ts'), 'utf8')}// drift\n`);
  assert.match(cli(['--restore-types', clone, CANDIDATE]).stderr, /remain clean/, 'another modified file blocks the restore');
  git(clone, 'checkout', '--quiet', '--', 'next-env.d.ts');
  const restored = cli(['--restore-types', clone, CANDIDATE]);
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(fs.readFileSync(tsconfig, 'utf8'), original);
  assert.equal(git(clone, 'status', '--porcelain=v1', '--untracked-files=all'), '');
  assert.equal(cli(['--restore-types', clone, CANDIDATE]).status, 0, 'restore is a no-op on a clean checkout');
  assert.equal(cli([clone, CANDIDATE]).status, 0);
});

// ---- policy adapters ---------------------------------------------------------------------
const rc8 = fs.readFileSync(path.join(__dirname, 'rc8-shared-host-gate.js'), 'utf8').replace(/\r\n/g, '\n');
test('RC8 enters handoff mode only after the version and the exact scope validate, and never mixes modes', () => {
  const prefix = rc8.split('const { transform, inlineFor, NAMED, EXPECTED_LOCATIONS }')[0] + '\nconst p0Scope = null;\n[isHandoffMaintenanceMode, isOAuthDiagnosticsMode];';
  const localRequire = createRequire(path.join(__dirname, 'rc8-shared-host-gate.js'));
  const run = (args, override) => vm.runInNewContext(prefix, { __dirname, process: { argv: ['node', 'rc8', ...args] },
    require: name => name === './marketclaw-handoff-gate-scope' && override ? override : localRequire(name) });
  const pass = { profile, verifyCandidate: () => withFixtureDigests(() => verifyWithGit(fixture(), CANDIDATE)) };
  assert.deepEqual([...run(['--handoff-candidate-root', candidateRoot], pass)], [true, false]);
  assert.deepEqual([...run([])], [false, false]);
  assert.deepEqual([...run(['--scope-version', 'v1.4.40-yuanpei-current-reply-test'])], [false, false]);
  assert.throws(() => run(['--handoff-candidate-root', candidateRoot], { ...pass, profile: { ...profile, version: 'v1.4.40-oauth-diagnostics-independent' } }));
  assert.throws(() => run(['--handoff-candidate-root']), /invalid scope arguments/);
  assert.throws(() => run(['--handoff-candidate-root', candidateRoot, 'extra']), /invalid scope arguments/);
  for (const overrides of [{ 'rev-parse HEAD': HANDOFF }, { [`rev-parse --verify ${SOURCE_REF}`]: HANDOFF },
    { [`diff --name-status --no-renames ${PRODUCTION} ${CANDIDATE}`]: '' }, { 'status --porcelain=v1 --untracked-files=all': 'M tsconfig.json' }]) {
    assert.throws(() => run(['--handoff-candidate-root', candidateRoot],
      { ...pass, verifyCandidate: () => withFixtureDigests(() => verifyWithGit(fixture(overrides), CANDIDATE)) }), { code: 'ERR_ASSERTION' });
  }
  assert.equal((rc8.match(/if \(!p0Scope && !isOAuthDiagnosticsMode && !isHandoffMaintenanceMode\)/g) || []).length, 3, 'only the three historical file-set comparisons are replaced');
  assert.equal((rc8.match(/isHandoffMaintenanceMode/g) || []).length, 5, 'handoff mode skips nothing else in RC8');
});

test('both policy adapters refuse the gate checkout itself before dependencies or Docker', () => {
  for (const script of ['rc8-shared-host-gate.js', 'security-patch-contract.test.js']) {
    const result = spawnSync(process.execPath, [path.join(__dirname, script), '--handoff-candidate-root', root], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '' } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /candidate checkout HEAD mismatch|registered source ref/);
  }
  const contract = fs.readFileSync(path.join(__dirname, 'security-patch-contract.test.js'), 'utf8');
  assert.match(contract, /if \(independentScope\) \{\n\s+assert\.deepEqual\(pkg, previousPackage,[^\n]*\n\s+assert\.deepEqual\(lock, previousLock,/,
    'the handoff candidate must keep the production manifest and dependency lock');
});

// ---- workflows ---------------------------------------------------------------------------
function jobSection(source, job) { return source.split(`  ${job}:\n`)[1].split(/\n  [\w-]+:\n/)[0]; }
function jobExpression(source, job, key) {
  const value = jobSection(source, job).split('\n').find(line => line.trimStart().startsWith(`${key}: `)).trim().slice(key.length + 2);
  return value.startsWith('${{') ? value.slice(3, -2).trim() : JSON.stringify(value);
}
const evaluate = (expression, context) => vm.runInNewContext(expression, context);
function context(event, ref, sha, { head = 'codex/other', fork = false, number = 123, repository = 'yfccccc/qiweimarket' } = {}) {
  return { github: { event_name: event, ref, sha: profile.workflowBase, repository, head_ref: head,
    event: { pull_request: { number, head: { sha: '1'.repeat(40), repo: { full_name: fork ? 'fork/repo' : repository } } } } },
    inputs: { candidate_sha: sha, temporary_self_hosted: false } };
}
const HANDOFF_REF = 'refs/heads/codex/marketclaw-handoff-gate';
const OAUTH_REF = 'refs/heads/codex/oauth-diagnostics-gate-5ed1512';
const OAUTH_SHAS = ['5ed1512c2fe0cfa9b318f7a49d902ca52fe6f7f2', 'd0b58ec66a2d091de3b056bdc177f387fef621b6'];

test('dispatch guard: only the gate branch, the exact candidate and the registered repository pass; OAuth dispatch is unchanged', () => {
  const guard = gate.split('      - name: Validate explicit candidate binding before checkout\n')[1].split('      - name: Checkout independent gate policy\n')[0]
    .split('        run: |\n')[1].split('\n').map(line => line.slice(10)).join('\n');
  assert.ok(gate.indexOf('Validate explicit candidate binding') < gate.indexOf('uses: actions/checkout'));
  assert.equal(spawnSync(bash, ['-n', '-c', guard]).status, 0);
  for (const ref of [HANDOFF_REF, OAUTH_REF, 'refs/heads/main', 'refs/heads/codex/marketclaw-oom-livefix', 'refs/heads/codex/marketclaw-recovery-20261203',
    'refs/heads/codex/marketclaw-handoff-build-fix', 'refs/heads/codex/marketclaw-handoff-gate-2', 'refs/tags/codex/marketclaw-handoff-gate', 'refs/heads/other']) {
    for (const sha of [CANDIDATE, HANDOFF, PRODUCTION, ...SUPERSEDED, ...OAUTH_SHAS, profile.workflowBase, CANDIDATE.slice(0, 12), '']) {
      for (const repository of ['yfccccc/qiweimarket', 'yinuocheng123-cloud/qiweimarket', 'someone/qiweimarket']) {
        const ctx = context('workflow_dispatch', ref, sha, { repository });
        assert.equal(evaluate(jobExpression(gate, 'release-gate', 'if'), ctx), true, 'every dispatch must reach the guard');
        assert.equal(evaluate(jobExpression(gate, 'customer-operations-candidate', 'if'), ctx), false, 'no secondary dispatch path');
        const candidate = evaluate(jobExpression(gate, 'release-gate', 'GATE_CANDIDATE_SHA'), ctx);
        assert.equal(candidate, sha, 'an empty input never falls back to github.sha');
        const handoffFlag = evaluate(jobExpression(gate, 'release-gate', 'GATE_HANDOFF'), ctx);
        const independentFlag = evaluate(jobExpression(gate, 'release-gate', 'GATE_INDEPENDENT'), ctx);
        assert.equal(handoffFlag, ref === HANDOFF_REF);
        assert.equal(independentFlag, ref === OAUTH_REF);
        const result = spawnSync(bash, ['-c', guard], { encoding: 'utf8', env: { ...process.env, GATE_CANDIDATE_SHA: candidate, GATE_WORKFLOW_SHA: profile.workflowBase,
          GATE_INDEPENDENT: String(independentFlag), GATE_HANDOFF: String(handoffFlag), DISPATCH_EVENT: 'workflow_dispatch', DISPATCH_REF: ref,
          DISPATCH_REPOSITORY: repository, SELF_HOSTED_REQUESTED: 'false' } });
        assert.ifError(result.error);
        const expected = (ref === HANDOFF_REF && sha === CANDIDATE && repository === 'yfccccc/qiweimarket') || (ref === OAUTH_REF && OAUTH_SHAS.includes(sha));
        assert.equal(result.status === 0, expected, `${ref} / ${sha || 'EMPTY'} / ${repository}`);
      }
    }
  }
  const env = { ...process.env, GATE_CANDIDATE_SHA: CANDIDATE, GATE_WORKFLOW_SHA: profile.workflowBase, GATE_INDEPENDENT: 'false', GATE_HANDOFF: 'true',
    DISPATCH_EVENT: 'workflow_dispatch', DISPATCH_REF: HANDOFF_REF, DISPATCH_REPOSITORY: 'yfccccc/qiweimarket', SELF_HOSTED_REQUESTED: 'false' };
  assert.equal(spawnSync(bash, ['-c', guard], { env }).status, 0);
  for (const change of [{ GATE_WORKFLOW_SHA: '' }, { SELF_HOSTED_REQUESTED: 'true' }, { GATE_HANDOFF: 'false' }, { GATE_HANDOFF: '' }, { GATE_INDEPENDENT: 'true' },
    { DISPATCH_REPOSITORY: '' }, { GATE_CANDIDATE_SHA: `${CANDIDATE} ` }, { GATE_CANDIDATE_SHA: CANDIDATE.toUpperCase() }]) {
    assert.notEqual(spawnSync(bash, ['-c', guard], { env: { ...env, ...change } }).status, 0, JSON.stringify(change));
  }
  const withoutNewVariables = { ...env, GATE_INDEPENDENT: 'true', DISPATCH_REF: OAUTH_REF, GATE_CANDIDATE_SHA: OAUTH_SHAS[1] };
  delete withoutNewVariables.GATE_HANDOFF; delete withoutNewVariables.DISPATCH_REPOSITORY;
  assert.equal(spawnSync(bash, ['-c', guard], { env: withoutNewVariables }).status, 0, 'the earlier OAuth dispatch needs none of the new variables');
});

test('pull requests and every earlier branch select exactly what they selected before', () => {
  const before = previous('.github/workflows/v1-release-gate.yml');
  assert.equal(gate.split('  pull_request:')[1].split('  workflow_dispatch:')[0], before.split('  pull_request:')[1].split('  workflow_dispatch:')[0]);
  const heads = ['codex/customer-operations-export-v1', 'codex/oauth-diagnostics-gate-5ed1512', 'codex/yuanpei-v4-gate-846565f', 'codex/customer-operations-loop-20261122',
    'codex/customer-batch-handover-v1', 'codex/conversation-write-authorization', 'codex/unified-customer-release-v1432', 'codex/marketclaw-handoff-gate',
    'codex/marketclaw-oom-livefix', 'codex/owner-handoff-20261203', 'codex/other'];
  const contexts = [];
  for (const head of heads) for (const fork of [false, true]) for (const number of [115, 123]) contexts.push(context('pull_request', `refs/pull/${number}/merge`, '', { head, fork, number }));
  for (const ref of [OAUTH_REF, 'refs/heads/main', 'refs/heads/codex/yuanpei-v4-gate-846565f', 'refs/heads/codex/customer-operations-loop-20261122',
    'refs/heads/codex/unified-customer-release-v1432', 'refs/heads/codex/customer-operations-export-v1', 'refs/heads/other']) {
    contexts.push(context('workflow_dispatch', ref, OAUTH_SHAS[0]));
  }
  for (const ctx of contexts) {
    for (const job of ['release-gate', 'customer-operations-candidate']) for (const key of ['if', 'runs-on', 'GATE_CANDIDATE_SHA']) {
      assert.equal(evaluate(jobExpression(gate, job, key), ctx), evaluate(jobExpression(before, job, key), ctx), `${job}/${key}/${ctx.github.head_ref}/${ctx.github.ref}`);
    }
    for (const key of ['GATE_RELEASE_TAG', 'GATE_INDEPENDENT']) {
      assert.equal(evaluate(jobExpression(gate, 'release-gate', key), ctx), evaluate(jobExpression(before, 'release-gate', key), ctx), `${key}/${ctx.github.ref}`);
    }
    assert.equal(evaluate(jobExpression(gate, 'release-gate', 'GATE_HANDOFF'), ctx), false);
  }
  const handoff = context('workflow_dispatch', HANDOFF_REF, CANDIDATE);
  assert.equal(evaluate(jobExpression(gate, 'release-gate', 'GATE_RELEASE_TAG'), handoff), profile.version);
  assert.equal(evaluate(jobExpression(gate, 'release-gate', 'GATE_INDEPENDENT'), handoff), false);
  assert.equal(evaluate(jobExpression(gate, 'release-gate', 'runs-on'), handoff), 'ubuntu-latest');
});

const lines = text => text.split('\n');
function addedLines(now, before) {
  // Earlier lines must appear in the new text in the same order; whatever is not matched is reported.
  const current = lines(now);
  const used = new Set();
  const missing = [];
  let position = 0;
  for (const line of lines(before)) {
    const found = current.indexOf(line, position);
    if (found === -1) missing.push(line); else { used.add(found); position = found + 1; }
  }
  return { added: current.filter((_, index) => !used.has(index)), missing };
}

test('release gate keeps every earlier step in order; the handoff path only adds policy steps around them', () => {
  const before = previous('.github/workflows/v1-release-gate.yml');
  const changed = [
    ["        if: env.GATE_INDEPENDENT == 'true'", "        if: env.GATE_INDEPENDENT == 'true' || env.GATE_HANDOFF == 'true'"],
    ["        if: env.GATE_INDEPENDENT != 'true'", "        if: env.GATE_INDEPENDENT != 'true' && env.GATE_HANDOFF != 'true'"],
    ["        if: env.GATE_RELEASE_TAG == 'v1.4.40-yuanpei-current-reply-test' || env.GATE_INDEPENDENT == 'true'",
      "        if: env.GATE_RELEASE_TAG == 'v1.4.40-yuanpei-current-reply-test' || env.GATE_INDEPENDENT == 'true' || env.GATE_HANDOFF == 'true'"]
  ];
  // Undo the reviewed one-line edits, then every earlier line must still be present, in order.
  let normalised = gate.replace(/      GATE_RELEASE_TAG: \$\{\{ \(github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/codex\/marketclaw-handoff-gate'\) && 'v1\.4\.40-marketclaw-handoff-maintenance' \|\| /, '      GATE_RELEASE_TAG: ${{ ');
  assert.notEqual(normalised, gate);
  for (const [was, is] of changed) {
    assert.ok(normalised.includes(is) && !before.includes(is), is);
    normalised = normalised.replace(is, was);
  }
  const guardWas = before.split('          if [ "$DISPATCH_EVENT" = workflow_dispatch ]; then\n')[1].split('          fi\n')[0];
  const guardNow = normalised.split('            else\n')[1].split('            fi\n')[0];
  assert.deepEqual(lines(guardNow).filter(Boolean).map(line => line.slice(2)).filter(line => !line.includes('SELF_HOSTED') && !line.includes('GATE_HANDOFF')),
    lines(guardWas).filter(Boolean).filter(line => !line.includes('SELF_HOSTED')), 'the OAuth dispatch rules are byte-identical, only nested one level');
  const { added, missing } = addedLines(normalised, before);
  assert.deepEqual(missing.map(line => line.trim()), [
    'test "$DISPATCH_REF" = refs/heads/codex/oauth-diagnostics-gate-5ed1512 || { echo \'::error::Manual dispatch requires the independent OAuth gate branch\'; exit 1; }',
    '{ test "$GATE_CANDIDATE_SHA" = 5ed1512c2fe0cfa9b318f7a49d902ca52fe6f7f2 || test "$GATE_CANDIDATE_SHA" = d0b58ec66a2d091de3b056bdc177f387fef621b6; } || { echo \'::error::Manual dispatch requires an exact registered OAuth candidate SHA\'; exit 1; }',
    'test "$GATE_INDEPENDENT" = true'], 'only the three re-indented OAuth guard lines moved');
  for (const line of added) assert.ok(!/^\s+- run: /.test(line), `no unconditional command may be added: ${line}`);
  const steps = normalised.split('\n      - ').slice(1).filter(step => step.includes('GATE_HANDOFF') || step.includes('marketclaw-handoff'));
  for (const step of steps.filter(step => step.startsWith('name: ') && step.includes('marketclaw-handoff-gate-scope') || step.includes('--handoff-candidate-root'))) {
    assert.match(step, /\n        if: env\.GATE_HANDOFF == 'true'\n/, 'every handoff policy step is gated on the handoff flag');
  }
  assert.equal((gate.match(/persist-credentials: false/g) || []).length, 3);
  assert.equal((gate.match(/uses: actions\/checkout@v6/g) || []).length, (before.match(/uses: actions\/checkout@v6/g) || []).length);
  assert.doesNotMatch(gate, /contents: write|packages: write|docker push|gh workflow run|continue-on-error/);
  assert.match(gate, /permissions:\n  contents: read\n/);
  const order = ['Checkout exact candidate without injecting gate policy', 'Verify handoff policy identity, the exact same-image candidate and its repair regressions',
    '- run: npm ci', 'RC8 checks with policy-owned exact handoff scope', 'Keep only the registered archived workspace copies out of the application type check',
    '- run: npx next typegen', '- run: npx tsc --noEmit', '- run: npm run test:auth-mode', '- run: npm run build', 'name: Verify built candidate ID',
    'Restore the production tsconfig bytes before the image build', '- run: docker build', 'Verify RC11 shared Compose auth and existing-database integration',
    'Confirm the fixed handoff candidate and production inputs remain unchanged'];
  order.reduce((position, marker) => { const next = gate.indexOf(marker, position); assert.ok(next > position, `out of order: ${marker}`); return next; }, 0);
  assert.ok(gate.indexOf('RC8 checks with policy-owned exact handoff scope') < gate.indexOf('Keep only the registered archived'), 'RC8 sees the untouched candidate');
  for (const line of lines(gate).filter(l => /MARKETCLAW_BUILD_COMMIT:|--build-arg MARKETCLAW_BUILD_COMMIT|MARKETCLAW_IMAGE=marketclaw-v1:|image_id=/.test(l))) {
    assert.ok(line.includes('env.GATE_CANDIDATE_SHA') && !line.includes('GATE_WORKFLOW_SHA'), line);
  }
  assert.match(gate, /git -C \.\.\/gate-policy merge-base --is-ancestor 45d3cd7dc0e59e42dc6fcaf2b072e8d36fc8fb4f "\$GATE_WORKFLOW_SHA"/);
});

test('CI shared-host chain: earlier refs run every earlier command unchanged; the gate branch runs them all against the exact candidate', () => {
  const before = previous('.github/workflows/v1-ci.yml');
  const names = [...before.matchAll(/^  ([\w-]+):\n    name: /gm)].map(match => match[1]);
  assert.deepEqual([...ci.matchAll(/^  ([\w-]+):\n    name: /gm)].map(match => match[1]), names);
  for (const job of names.filter(name => name !== 'shared-host-release-chain')) assert.equal(jobSection(ci, job), jobSection(before, job), `${job} is untouched`);
  assert.equal(ci.split('jobs:\n')[0], before.split('jobs:\n')[0], 'triggers, permissions and concurrency are untouched');
  const now = jobSection(ci, 'shared-host-release-chain');
  const was = jobSection(before, 'shared-host-release-chain');
  const directory = "        working-directory: ${{ env.HANDOFF_GATE == 'true' && 'handoff-candidate' || '.' }}";
  const legacyIf = lines(was).find(line => line.includes('customer-operations-export-v1')) && lines(was).filter(line => line.trimStart().startsWith('if: ${{ !(('))[0];
  const reverted = now.replace(legacyIf.replace(/\)\) \}\}$/, ")) && env.HANDOFF_GATE != 'true' }}"), legacyIf);
  assert.notEqual(reverted, now);
  const { added, missing } = addedLines(reverted, was);
  assert.deepEqual(missing, [], 'no earlier line was removed or reordered');
  assert.equal(added.filter(line => line === directory).length, 6, 'install and the five remaining checks follow the candidate on the gate branch only');
  const commands = text => lines(text).filter(line => /^        run: /.test(line)).map(line => line.trim());
  assert.deepEqual(commands(reverted).filter(command => commands(was).includes(command)), commands(was));
  assert.deepEqual(commands(reverted).filter(command => !commands(was).includes(command)), ['run: |']);

  const flag = now.split('\n').find(line => line.trimStart().startsWith('HANDOFF_GATE: ')).trim().slice('HANDOFF_GATE: '.length).slice(3, -2).trim();
  assert.match(now, new RegExp(`HANDOFF_CANDIDATE_SHA: ${CANDIDATE}\\n`));
  const stepIf = name => now.split('\n      - name: ').find(step => step.startsWith(name)).split('\n').find(line => line.trimStart().startsWith('if: ')).trim().slice(4);
  const expression = value => value.startsWith('${{') ? value.slice(3, -2).trim() : value;
  const legacy = 'Validate shared-host Compose, Caddy, target vhost, scripts, scope, and migration freeze';
  const cases = [context('workflow_dispatch', HANDOFF_REF, ''), context('workflow_dispatch', OAUTH_REF, ''), context('workflow_dispatch', 'refs/heads/main', ''),
    context('workflow_dispatch', 'refs/heads/codex/customer-operations-export-v1', ''), context('workflow_dispatch', 'refs/heads/codex/marketclaw-oom-livefix', ''),
    context('pull_request', 'refs/pull/123/merge', '', { head: 'codex/marketclaw-handoff-gate' }), context('pull_request', 'refs/pull/123/merge', '', { head: 'codex/customer-operations-export-v1' }),
    context('pull_request', 'refs/pull/115/merge', '', { head: 'codex/customer-operations-loop-20261122', number: 115 })];
  for (const ctx of cases) {
    const handoff = evaluate(flag, ctx);
    assert.equal(handoff, ctx.github.event_name === 'workflow_dispatch' && ctx.github.ref === HANDOFF_REF);
    const env = { HANDOFF_GATE: String(handoff) };
    assert.equal(evaluate(expression(directory.trim().slice('working-directory: '.length)), { env }), handoff ? 'handoff-candidate' : '.');
    assert.equal(evaluate(expression(stepIf('Checkout the exact same-image handoff candidate')), { env }), handoff);
    assert.equal(evaluate(expression(stepIf('Validate the exact same-image handoff candidate')), { env }), handoff);
    const legacyBefore = evaluate(expression(was.split('\n      - name: ').find(step => step.startsWith(legacy)).split('\n').find(line => line.trimStart().startsWith('if: ')).trim().slice(4)), ctx);
    assert.equal(evaluate(expression(stepIf(legacy)), { ...ctx, env }), handoff ? false : legacyBefore, 'the registered legacy scope still runs wherever it ran before');
  }
  const block = now.split('      - name: Validate the exact same-image handoff candidate')[1].split('      - name: ')[0];
  assert.match(block, /\n        working-directory: handoff-candidate\n/);
  const script = block.split('        run: |\n')[1].split('\n').map(line => line.slice(10)).join('\n');
  assert.equal(spawnSync(bash, ['-n', '-c', script]).status, 0);
  assert.deepEqual(script.split('\n').filter(Boolean), ['set -euo pipefail', 'test "$GITHUB_REPOSITORY" = yfccccc/qiweimarket',
    'node --test ../scripts/marketclaw-handoff-gate-scope.test.js', 'node ../scripts/marketclaw-handoff-gate-scope.js --regression "$PWD" "$HANDOFF_CANDIDATE_SHA"',
    'node ../scripts/rc8-shared-host-gate.js --handoff-candidate-root "$PWD"', 'node ../scripts/marketclaw-handoff-gate-scope.js "$PWD" "$HANDOFF_CANDIDATE_SHA"']);
  const checkout = now.split('      - name: Checkout the exact same-image handoff candidate')[1].split('      - name: ')[0];
  assert.match(checkout, /ref: \$\{\{ env\.HANDOFF_CANDIDATE_SHA \}\}\n\s+path: handoff-candidate\n\s+fetch-depth: 0\n\s+persist-credentials: false\n/);
  assert.doesNotMatch(checkout, /repository:|token:|ssh-key:|sparse-checkout|filter:/);
  assert.doesNotMatch(ci, /continue-on-error|contents: write/);
});

test('secret-scan configuration and earlier registered scopes are not part of this change', () => {
  const changed = git(root, 'diff', '--name-only', profile.workflowBase, '--').split('\n').filter(Boolean)
    .concat(git(root, 'ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean));
  for (const file of changed) {
    assert.doesNotMatch(file, /gitleaks|^\.gitleaksignore$|^app\/|^components\/|^lib\/|^prisma\/|^deployment\/|^Dockerfile$|^package(?:-lock)?\.json$|^tsconfig\.json$|^next\.config|^proxy\.ts$|^instrumentation\.ts$/, file);
    assert.doesNotMatch(file, /oauth-diagnostics-release-scope\.(?:js|json)$|wecom-p0-release-scope\.js$|-release-scope\.json$/, `earlier registration must stay as reviewed: ${file}`);
  }
  assert.equal(jobSection(ci, 'security-scan'), jobSection(previous('.github/workflows/v1-ci.yml'), 'security-scan'));
});
