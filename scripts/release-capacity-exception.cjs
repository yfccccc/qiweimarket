// One owner-approved release window. Default common.sh capacity rules are unchanged.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync, spawn } = require('node:child_process');

const LEGACY_TARGET = Object.freeze({
  version: 'v1.4.31', commit: 'c750f9e2ec62d037587dda34680777576f67f561',
  digest: 'sha256:bd18c22670c67a22f606ccacabe4c74e1359e23ac919ffdf390c9cff6f5291e1',
  instanceId: '665f5c30-fa77-4a19-90be-e078c3203a32', publicUrl: 'https://market.zhengmu.cn',
  enterpriseId: 'cmuhz51bl0000ox0rj6jluaqv', corpId: 'wpBti9DwAAgfIfuGKWQFjrS5xVr0N42w',
  approvalId: 'yuanpei-v1431-20261107'
});
const invokedVersion = process.argv[2] === 'check' ? process.argv[3] : process.argv[4];
const release = invokedVersion === 'v1.4.33' || process.env.MARKETCLAW_CAPACITY_RELEASE === 'v1.4.33'
  ? require('./release-capacity-v1433.json') : null;
const retry = release && process.env.MARKETCLAW_CAPACITY_ATTEMPT === 'v1433-retry-1';
assert.ok(!process.env.MARKETCLAW_CAPACITY_ATTEMPT || retry, 'unknown capacity attempt');
const TARGET = retry ? Object.freeze({ ...release.target, approvalId: release.retry.approvalId })
  : release ? Object.freeze(release.target) : LEGACY_TARGET;
const ROOT = retry ? release.retry.root : release?.root ?? '/opt/marketclaw/release-artifacts/1.4.31-c750f9e2';
const RECEIPT = retry ? release.retry.receipt : release?.receipt ?? '/opt/marketclaw/release-runner/capacity-exceptions/yuanpei-v1431-20261107.json';
const budgetKeys = ['imageCompressedBytes', 'imageUnpackedBytes', 'backupBytes', 'restoreBytes', 'migrationWalBytes', 'startupTemporaryBytes'];
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function validatePlan(plan, identity, now = Date.now()) {
  for (const key of ['version', 'commit', 'digest']) {
    assert.equal(identity[key], TARGET[key], 'release outside one-time approval');
    assert.equal(plan[key], TARGET[key], 'approval identity mismatch');
  }
  for (const key of ['instanceId', 'publicUrl', 'enterpriseId', 'corpId', 'approvalId']) assert.equal(plan[key], TARGET[key]);
  assert.equal(plan.environment, 'production');
  assert.equal(plan.ownerApproved, true);
  for (const key of ['approvedBy', 'operator', 'reason']) assert.ok(typeof plan[key] === 'string' && plan[key].trim().length > 0 && plan[key].length <= 300);
  const issued = Date.parse(plan.approvedAt), expires = Date.parse(plan.expiresAt);
  assert.ok(Number.isFinite(issued) && Number.isFinite(expires) && issued <= now && now < expires, 'approval expired or not yet valid');
  assert.ok(issued >= Date.parse(release?.earliestApproval ?? '2026-11-07T00:00:00Z') && expires - issued <= 2 * 3600000, 'window must be at most two hours');
  let required = 0;
  for (const key of budgetKeys) {
    assert.ok(Number.isSafeInteger(plan.budget?.[key]) && plan.budget[key] > 0, 'missing measured capacity component');
    required += plan.budget[key];
  }
  // Account for both compressed content and unpack staging, without counting any cleanup.
  required += plan.budget.imageCompressedBytes + plan.budget.imageUnpackedBytes;
  assert.ok(Number.isSafeInteger(required));
  assert.ok(plan.budget.imageCompressedBytes >= 1.25 * 1024 ** 3, 'approved compressed-space allowance understated');
  assert.ok(plan.budget.imageUnpackedBytes >= 1.25 * 1024 ** 3, 'approved unpacked-space allowance understated');
  assert.ok(Number.isSafeInteger(plan.rollbackReserveBytes) && plan.rollbackReserveBytes >= 4 * 1024 ** 3, 'rollback reserve below four GiB');
  assert.ok(Array.isArray(plan.evidence) && plan.evidence.length > 0 && plan.evidence.every(x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)), 'measured evidence hashes required');
  return required;
}

function checkCapacity(plan, baseline, free, now = Date.now()) {
  const required = validatePlan(plan, plan, now);
  assert.ok(Number.isSafeInteger(free) && free >= 0 && Number.isSafeInteger(baseline));
  assert.ok(baseline >= required + plan.rollbackReserveBytes + (release ? 256 * 1024 ** 2 : 0), 'dynamic peak plus rollback reserve cannot fit');
  assert.ok(free >= plan.rollbackReserveBytes + 256 * 1024 ** 2, 'dynamic reserve early-stop threshold');
  assert.ok(baseline - free <= required, 'observed growth exceeds measured budget');
  const operationStart = plan.operationStartFreeBytes ?? baseline;
  assert.ok(Number.isSafeInteger(operationStart) && operationStart >= 0, 'invalid operation-start measurement');
  assert.ok(Math.max(baseline, operationStart) - free <= (release ? required : 3.5 * 1024 ** 3), release ? 'approved measured peak exceeded' : 'owner-approved v1431 growth ceiling exceeded');
}

function artifactSource(archive, checksum) {
  if (archive === '-' && checksum === '-') return 'registry';
  assert.equal(archive, ROOT + '/image.tar', 'offline archive outside exact release');
  assert.equal(checksum, ROOT + '/image.tar.sha256', 'offline checksum outside exact release');
  return 'offline';
}

function availableBytes() {
  const rows = execFileSync('df', ['-Pk', '/'], { encoding: 'utf8', timeout: 5000 }).trim().split('\n');
  const fields = rows.at(-1).trim().split(/\s+/);
  assert.ok(/^\d+$/.test(fields[3]));
  return Number(fields[3]) * 1024;
}
function privateFile(file) {
  const stat = fs.lstatSync(file);
  assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.uid === 0 && (stat.mode & 0o077) === 0, 'root-private regular file required');
  return fs.readFileSync(file);
}
function hostCheck() {
  assert.equal(process.platform, 'linux'); assert.equal(process.getuid(), 0);
  assert.equal(fs.readFileSync('/var/lib/cloud/data/instance-id', 'utf8').trim(), TARGET.instanceId, 'wrong host');
}
function birth(pid) { return fs.readFileSync('/proc/' + pid + '/stat', 'utf8').split(') ').at(-1).split(' ')[19]; }
function consumeOnce(file, record) {
  fs.writeFileSync(file, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
}
function checkReceipt(record, plan, session, now, actualBirth) {
  assert.equal(record.status, 'RUNNING', 'exception ended');
  assert.equal(record.sessionHash, hash(session || ''), 'different invocation');
  assert.equal(record.planHash, hash(JSON.stringify(plan)), 'plan changed');
  assert.equal(record.parentBirth, actualBirth, 'supervisor no longer owns this window');
  validatePlan(plan, plan, now);
}

async function main(args) {
  const mode = args.shift();
  if (mode === 'validate') {
    const [file, version, commit, digest] = args;
    validatePlan(JSON.parse(fs.readFileSync(file, 'utf8')), { version, commit, digest });
    console.log('capacityExceptionIdentity=PASS dynamicMeasurement=PENDING'); return;
  }
  hostCheck();
  if (mode === 'check') {
    const [version, commit, digest] = args;
    assert.equal(process.env.MARKETCLAW_CAPACITY_EXCEPTION_RECEIPT, RECEIPT);
    const record = JSON.parse(privateFile(RECEIPT));
    validatePlan(record.plan, { version, commit, digest });
    checkReceipt(record, record.plan, process.env.MARKETCLAW_CAPACITY_EXCEPTION_SESSION, Date.now(), birth(record.parentPid));
    checkCapacity(record.plan, record.baseline, availableBytes());
    console.log('capacityExceptionDynamicGate=PASS'); return;
  }
  assert.equal(mode, 'run');
  const [file, version, commit, digest, runner, metadata, archive, checksum, smoke] = args;
  if (retry) {
    const previous = JSON.parse(privateFile(release.receipt));
    assert.equal(previous.status, 'ENDED', 'original one-use execution still active');
    for (const key of ['version', 'commit', 'digest', 'approvalId']) assert.equal(previous.plan[key], release.target[key]);
  }
  assert.equal(file, ROOT + '/capacity-exception.json');
  assert.equal(runner, ROOT + '/release-formal-slot.sh');
  assert.equal(metadata, ROOT + '/release-build.json');
  assert.equal(smoke, ROOT + '/release-production-smoke.cjs');
  if (artifactSource(archive, checksum) === 'offline') {
    // The existing runner checks the checksum and the official archive identity.
    // Reject aliases and externally writable input before creating a one-use receipt.
    for (const p of [archive, checksum]) {
      const st = fs.lstatSync(p);
      assert.ok(st.isFile() && !st.isSymbolicLink() && st.uid === 0 && (st.mode & 0o077) === 0, 'root-private offline input required');
    }
  }
  for (const p of [ROOT, path.dirname(RECEIPT)]) {
    if (!fs.existsSync(p)) fs.mkdirSync(p, { mode: 0o700 });
    const st = fs.lstatSync(p); assert.ok(st.isDirectory() && !st.isSymbolicLink() && st.uid === 0 && (st.mode & 0o022) === 0);
  }
  const plan = JSON.parse(privateFile(file));
  validatePlan(plan, { version, commit, digest });
  const profilePath = '/opt/marketclaw/release-runner/production.env';
  const profile = privateFile(profilePath).toString('utf8');
  for (const [key, expected] of Object.entries({ MC_EXPECTED_ENTERPRISE_ID: TARGET.enterpriseId, MC_EXPECTED_CORP_ID: TARGET.corpId, MC_PUBLIC_URL: TARGET.publicUrl })) {
    const lines = profile.split(/\r?\n/).filter(line => line.startsWith(key + '='));
    assert.equal(lines.length, 1, 'ambiguous production identity');
    const raw = lines[0].slice(key.length + 1);
    assert.ok([expected, `'${expected}'`, `"${expected}"`].includes(raw), 'wrong enterprise deployment profile');
  }
  const identity = JSON.parse(fs.readFileSync(metadata, 'utf8'));
  assert.equal(identity.commitSHA, commit); assert.equal(identity.imageDigest, digest); assert.equal(identity.releaseTag, version);
  if (release) assert.equal(hash(profile), release.productionProfileSHA256, 'production profile changed after verification');
  const baseline = availableBytes(); checkCapacity(plan, baseline, baseline);
  const session = crypto.randomBytes(32).toString('hex');
  const record = { status: 'RUNNING', startedAt: new Date().toISOString(), parentPid: process.pid, parentBirth: birth(process.pid), sessionHash: hash(session), planHash: hash(JSON.stringify(plan)), plan, baseline, minimumFreeBytes: baseline };
  // A fixed, non-deleted receipt prevents reusing this approval even after failure.
  consumeOnce(RECEIPT, record);
  let child, timer, cancelled = false;
  const stop = () => {
    if (cancelled) return;
    cancelled = true;
    clearInterval(timer);
    // Signal once: the runner needs its reserved space and time to roll back
    // the application. Repeated signals would interrupt that recovery.
    if (child?.pid) { try { process.kill(-child.pid, 'SIGTERM'); } catch {} }
  };
  const signals = ['SIGTERM', 'SIGINT', 'SIGHUP'];
  for (const signal of signals) process.on(signal, stop);
  try {
    child = spawn('sh', [runner, version, commit, metadata, archive, checksum, smoke, digest], {
      detached: true, stdio: 'inherit', env: { ...process.env, MARKETCLAW_FORMAL_SLOT_PROFILE: profilePath, MARKETCLAW_CAPACITY_EXCEPTION_RECEIPT: RECEIPT, MARKETCLAW_CAPACITY_EXCEPTION_SESSION: session }
    });
    timer = setInterval(() => {
      try {
        const free = availableBytes(); record.minimumFreeBytes = Math.min(free, record.minimumFreeBytes);
        checkCapacity(plan, baseline, free);
      } catch { console.error('capacityExceptionDynamicGate=FAIL supervisor stopping this release only'); stop(); }
    }, 1000);
    const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', resolve); });
    process.exitCode = cancelled || code !== 0 ? 1 : 0;
  } finally {
    clearInterval(timer);
    for (const signal of signals) process.removeListener(signal, stop);
    record.status = 'ENDED'; record.endedAt = new Date().toISOString(); record.cancelled = cancelled;
    fs.writeFileSync(RECEIPT, JSON.stringify(record), { mode: 0o600 });
  }
}
module.exports = { TARGET, validatePlan, checkCapacity, checkReceipt, consumeOnce, hash, artifactSource };
if (require.main === module) main(process.argv.slice(2)).catch(() => { console.error('capacityException=FAIL closed; inspect non-secret approval and budget evidence'); process.exitCode = 1; });
