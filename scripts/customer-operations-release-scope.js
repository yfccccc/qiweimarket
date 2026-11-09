// Independent reviewed GitHub candidate; no deployment or old-profile relaxation.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const manifest = require('./customer-operations-release-scope.json');
const VERSION = 'v1.0.0-customer-operations-v1-test';
const BASELINE = '6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4';
function assertScope(actual, version = VERSION, baseline = BASELINE) {
  assert.equal(version, VERSION, 'unsupported candidate');
  assert.equal(baseline, BASELINE, 'wrong baseline');
  assert.equal(manifest.version, VERSION); assert.equal(manifest.baseline, BASELINE);
  const expected = manifest.files;
  assert.equal(new Set(expected).size, expected.length, 'duplicate reviewed path');
  assert.equal(new Set(actual).size, actual.length, 'duplicate actual path');
  for (const file of expected) assert.ok(file && !/[?*\\]/.test(file) && !file.endsWith('/') && !file.split('/').includes('..'), 'exact repository paths only');
  assert.deepEqual([...actual].sort(), [...expected].sort(), 'candidate must contain exactly the reviewed files');
}
function verify(staged = false) {
  const root = path.resolve(__dirname, '..');
  const git = args => execFileSync('git', args, {cwd:root, encoding:'utf8'}).trim();
  git(['merge-base','--is-ancestor',BASELINE,'HEAD']);
  if (!staged) assert.equal(git(['diff','--name-only','HEAD']), '', 'tracked source must match committed candidate');
  const names = git(['diff',...(staged?['--cached']:[]),'--name-only',BASELINE,...(staged?[]:['HEAD'])]).split(/\r?\n/).filter(Boolean);
  assertScope(names);
  // Fixed legacy scopes, schema, auth, dependencies and deployment assets stay outside this candidate.
  const frozen = ['prisma','integrations/wecom-datazone','lib/wecom','lib/auth','lib/auth-mode.ts','proxy.ts','deployment','scripts/start.js','scripts/wecom-p0-release-scope.js','scripts/wecom-p0-release-scope.test.js','package.json','package-lock.json','Dockerfile','next.config.mjs','next-env.d.ts','tsconfig.json'];
  assert.equal(git(['diff',...(staged?['--cached']:[]),'--name-only',BASELINE,...(staged?[]:['HEAD']),'--',...frozen]), '', 'frozen boundary changed');
  return {status:'PASS',version:VERSION,baseline:BASELINE,files:names.length,scope:staged?'EXACT_INDEX':'COMMITTED_GIT',deploymentPermission:'NONE'};
}
if (require.main === module) {
  assert.ok(process.argv.length===2 || (process.argv.length===3 && process.argv[2]==='--staged'));
  console.log(JSON.stringify(verify(process.argv[2]==='--staged')));
}
module.exports = {VERSION,BASELINE,assertScope,verify};
