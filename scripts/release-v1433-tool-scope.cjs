const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const application = '54d0bf8cd7f065847394150aba3ab5ab0df16a4a';
const allowed = [
  '.github/workflows/v1433-deployment-tool.yml',
  'deployment/shared-host/release/v1433-candidate.network.yml',
  'deployment/shared-host/scripts/release-formal-slot.sh',
  'deployment/shared-host/scripts/release-v1433-rollback.sh',
  'docs/version-history/2026-11-10-v1433-production.md',
  'docs/version-history/INDEX.md',
  'scripts/release-capacity-exception.cjs',
  'scripts/release-capacity-v1433.json',
  'scripts/release-capacity-v1433.test.js',
  'scripts/release-v1433-tool-scope.cjs'
].sort();
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
git('merge-base', '--is-ancestor', application, 'HEAD');
assert.equal(git('diff', '--name-only', 'HEAD').trim(), '', 'tracked tooling tree must be clean');
assert.deepEqual(git('diff', '--name-only', application, 'HEAD').trim().split(/\r?\n/), allowed);
console.log('exactDeploymentToolScope=PASS applicationCommit=' + application);
