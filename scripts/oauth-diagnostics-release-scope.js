'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const profile = require('./oauth-diagnostics-release-scope.json');

function verifyWithGit(git, candidateSha) {
  assert.equal(candidateSha, profile.application, 'candidate must be the exact approved SHA');
  assert.equal(git(['rev-parse', 'HEAD']), candidateSha, 'candidate checkout HEAD mismatch');
  assert.equal(git(['show', '-s', '--format=%P', candidateSha]), profile.baseline, 'candidate must have exactly the production baseline as its only parent');
  const expected = Object.keys(profile.files).sort();
  const changed = git(['diff', '--name-status', '--no-renames', profile.baseline, candidateSha]).split('\n').filter(Boolean).sort();
  assert.deepEqual(changed, expected.map(file => `M\t${file}`).sort(), 'exact three modified files required; no additions/deletions/renames');
  for (const [file, blob] of Object.entries(profile.files)) {
    assert.equal(git(['rev-parse', `${candidateSha}:${file}`]), blob, `blob mismatch: ${file}`);
  }
  assert.equal(git(['status', '--porcelain=v1', '--untracked-files=all']), '', 'candidate checkout must remain clean');
  return { version: profile.version, baseline: profile.baseline, candidateSha, files: expected, status: 'PASS_SCOPE_ONLY' };
}

function verifyCandidate(root, candidateSha = profile.application) {
  const git = args => execFileSync('git', args, { cwd: path.resolve(root), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  return verifyWithGit(git, candidateSha);
}

module.exports = { profile, verifyWithGit, verifyCandidate };
if (require.main === module) {
  assert.equal(process.argv.length, 4, 'usage: node oauth-diagnostics-release-scope.js <candidate-root> <candidate-sha>');
  console.log(JSON.stringify(verifyCandidate(process.argv[2], process.argv[3])));
}
