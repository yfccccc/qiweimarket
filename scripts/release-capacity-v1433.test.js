const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const profile = require('./release-capacity-v1433.json');
const helper = path.join(__dirname, 'release-capacity-exception.cjs');
const shell = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : '/bin/sh';
const scripts = path.join(__dirname, '../deployment/shared-host/scripts');

test('release exception is limited to v1.4.33 and the measured budget plus reserve', () => {
  const result = spawnSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const { TARGET, validatePlan, checkCapacity, artifactSource } = require(${JSON.stringify(helper)});
    const profile = require(${JSON.stringify(path.join(__dirname, 'release-capacity-v1433.json'))});
    assert.deepEqual(TARGET, profile.target);
    const now = Date.parse('2026-11-10T14:00:00Z');
    const gib = 1024 ** 3;
    const plan = {...TARGET, environment:'production', ownerApproved:true, approvedBy:'synthetic',
      operator:'synthetic', reason:'test', approvedAt:new Date(now - 1000).toISOString(),
      expiresAt:new Date(now + 1000).toISOString(), rollbackReserveBytes:4*gib, evidence:['a'.repeat(64)],
      budget:{imageCompressedBytes:1.25*gib,imageUnpackedBytes:1.25*gib,backupBytes:gib/8,
        restoreBytes:gib/8,migrationWalBytes:gib/4,startupTemporaryBytes:gib/2}};
    const peak = validatePlan(plan, TARGET, now);
    assert.equal(peak, 6*gib);
    const required = peak + 4.25*gib;
    checkCapacity(plan, required, required, now);
    assert.throws(() => checkCapacity(plan, required-1, required-1, now));
    assert.throws(() => checkCapacity(plan, required, 4.25*gib-1, now));
    assert.throws(() => checkCapacity({...plan,operationStartFreeBytes:required+1},required,4.25*gib,now));
    for (const patch of [{version:'v1.4.31'},{digest:'sha256:'+'0'.repeat(64)},{instanceId:'wrong'},
      {approvalId:'yuanpei-v1431-20261107'},{expiresAt:new Date(now+3*3600000).toISOString()},
      {rollbackReserveBytes:4*gib-1}]) assert.throws(() => validatePlan({...plan,...patch},TARGET,now));
    assert.equal(artifactSource(profile.root+'/image.tar',profile.root+'/image.tar.sha256'),'offline');
    assert.throws(() => artifactSource('/opt/marketclaw/release-artifacts/1.4.31-c750f9e2/image.tar',profile.root+'/image.tar.sha256'));
  `], { encoding: 'utf8', env: { ...process.env, MARKETCLAW_CAPACITY_RELEASE: 'v1.4.33' } });
  assert.equal(result.status, 0, result.stderr);
  assert.match(profile.receipt, /marketclaw-v1433-20261110\.json$/);
});

test('formal slot uses read-only migration status for this release and retains the legacy branch', () => {
  const source = fs.readFileSync(path.join(scripts, 'release-formal-slot.sh'), 'utf8').replace(/\r/g, '');
  const end = source.indexOf('printf \'%s\\n\' \'databaseRestoreVerified=true\'');
  const begin = source.lastIndexOf('if [ "$guarded_release" = true ]; then', end);
  assert.ok(begin > 0 && end > begin);
  for (const [flag, mode] of [['true', 'status'], ['false', 'deploy']]) {
    const mock = `set -eu\nguarded_release=${flag}\nrelease=/mock\nMC_CANDIDATE_ROOT=/mock\nformal_capacity_gate() { echo gate; }\ncandidate_compose() { echo "$*"; }\ndocker() { echo "$*"; }\n`;
    const output = execFileSync(shell, ['-s'], { input: mock + source.slice(begin, end), encoding: 'utf8' });
    assert.match(output, new RegExp('^gate\\n[\\s\\S]*migrate ' + mode + '\\n$'));
  }
});

test('network retry requires an independent approval ID and release directory', () => {
  const result = spawnSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const profile = require(${JSON.stringify(path.join(__dirname, 'release-capacity-v1433.json'))});
    const { TARGET, validatePlan, artifactSource } = require(${JSON.stringify(helper)});
    assert.equal(TARGET.approvalId, profile.retry.approvalId);
    assert.notEqual(TARGET.approvalId, profile.target.approvalId);
    assert.notEqual(profile.retry.receipt, profile.receipt);
    assert.throws(() => validatePlan(profile.target,TARGET),
      {code:'ERR_ASSERTION',actual:profile.target.approvalId,expected:TARGET.approvalId});
    assert.equal(artifactSource(profile.retry.root+'/image.tar',profile.retry.root+'/image.tar.sha256'),'offline');
    assert.throws(() => artifactSource(profile.root+'/image.tar',profile.root+'/image.tar.sha256'));
  `], {encoding:'utf8', env:{...process.env,MARKETCLAW_CAPACITY_RELEASE:'v1.4.33',MARKETCLAW_CAPACITY_ATTEMPT:'v1433-retry-1'}});
  assert.equal(result.status,0,result.stderr);
});
