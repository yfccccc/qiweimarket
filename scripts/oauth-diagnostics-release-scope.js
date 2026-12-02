'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const profile = require('./oauth-diagnostics-release-scope.json');

function verifyWithGit(git, candidateSha) {
  const packaging = candidateSha === profile.packaging.application;
  assert.ok(candidateSha === profile.application || packaging, 'candidate must be the exact approved SHA');
  assert.equal(git(['rev-parse', 'HEAD']), candidateSha, 'candidate checkout HEAD mismatch');
  assert.equal(git(['show', '-s', '--format=%P', candidateSha]), packaging ? profile.application : profile.baseline, 'candidate must have exactly its fixed baseline as its only parent');
  const files = packaging ? {...profile.files, Dockerfile: profile.packaging.dockerfile} : profile.files;
  if (packaging) {
    assert.equal(git(['show', '-s', '--format=%P', profile.application]), profile.baseline, 'diagnostic parent must retain the production baseline');
    assert.equal(git(['diff', '--name-status', '--no-renames', profile.application, candidateSha]), 'M\tDockerfile', 'packaging may change only Dockerfile');
  }
  const expected = Object.keys(files).sort();
  const changed = git(['diff', '--name-status', '--no-renames', profile.baseline, candidateSha]).split('\n').filter(Boolean).sort();
  assert.deepEqual(changed, expected.map(file => `M\t${file}`).sort(), 'exact three diagnostic files plus registered packaging only; no additions/deletions/renames');
  for (const [file, blob] of Object.entries(files)) {
    assert.equal(git(['rev-parse', `${candidateSha}:${file}`]), blob, `blob mismatch: ${file}`);
  }
  assert.equal(git(['status', '--porcelain=v1', '--untracked-files=all']), '', 'candidate checkout must remain clean');
  return { version: profile.version, baseline: profile.baseline, candidateSha, files: expected, status: 'PASS_SCOPE_ONLY' };
}

function verifyCandidate(root, candidateSha) {
  const git = args => execFileSync('git', args, { cwd: path.resolve(root), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const head = git(['rev-parse', 'HEAD']);
  return verifyWithGit(git, candidateSha || (head === profile.packaging.application ? head : profile.application));
}

function originalAuthModeTsconfig(original, generated) {
  const expected = JSON.parse(original);
  assert.ok(Array.isArray(expected.include), 'candidate tsconfig include must be an array');
  expected.include.push('.next-auth-mode-acceptance/dev/types/**/*.ts');
  assert.deepEqual(JSON.parse(generated), expected, 'only the exact Next auth-mode generated include may be restored');
  return original;
}

function restoreAuthModeTypes(root, candidateSha) {
  const git = args => execFileSync('git', args, {cwd: path.resolve(root), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  const status = git(['status', '--porcelain=v1', '--untracked-files=all']);
  assert.ok(status === '' || status === 'M tsconfig.json', `unexpected source changes after auth-mode test: ${status}`);
  verifyWithGit(args => args[0] === 'status' ? '' : git(args), candidateSha);
  if (status) {
    const original = execFileSync('git', ['show', `${candidateSha}:tsconfig.json`], {cwd: path.resolve(root), encoding: 'utf8'});
    const file = path.join(path.resolve(root), 'tsconfig.json');
    const restored = originalAuthModeTsconfig(original, fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, restored);
  }
  return verifyCandidate(root, candidateSha);
}

module.exports = { profile, verifyWithGit, verifyCandidate, originalAuthModeTsconfig, restoreAuthModeTypes };
if (require.main === module) {
  const restore = process.argv[2] === '--restore-auth-mode-types';
  assert.equal(process.argv.length, restore ? 5 : 4, 'usage: node oauth-diagnostics-release-scope.js [--restore-auth-mode-types] <candidate-root> <candidate-sha>');
  console.log(JSON.stringify(restore ? restoreAuthModeTypes(process.argv[3], process.argv[4]) : verifyCandidate(process.argv[2], process.argv[3])));
}
