const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
const path = require('node:path');
const target = new URL(process.env.DATABASE_URL || '');
assert.equal(target.hostname, '127.0.0.1');
assert.equal(target.pathname, '/marketclaw_admin_recovery_test');
assert.notEqual(process.env.NODE_ENV, 'production');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient(); const peer = new PrismaClient();
const suiteId = `synthetic-recovery-${randomBytes(8).toString('hex')}`;
Object.assign(process.env, { WECOM_SUITE_ID: suiteId, WECOM_SUITE_SECRET: 'synthetic-only',
  WECOM_CREDENTIAL_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  MARKETCLAW_SESSION_SECRET: randomBytes(48).toString('hex'), WECOM_APP_ORIGIN: 'https://synthetic.invalid' });
global.fetch = async () => { throw new Error('REAL_PROVIDER_NETWORK_FORBIDDEN'); };
const root = path.resolve(__dirname, '..');
const { loadTypescriptModule } = require('./typescript-module-loader');
let holdProof;
const readAdministratorProof = async input => {
  assert.equal(input.suiteId, suiteId); assert.match(input.permanentCode, /^synthetic-current-/);
  if (holdProof) await holdProof();
  return { corpId: input.corpId, corpName: 'Synthetic company', agentId: '1000014', authMode: 0, userId: 'synthetic-admin', checkedAt: Date.now() };
};
const overrides = { '@/lib/prisma': { prisma: db },
  '@/lib/wecom/admin-verification-provider': { readAdministratorProof },
  '@/lib/wecom/provider-client': { clearWecomProviderCaches() {}, exchangePermanentCode() { throw new Error('EXCHANGE_FORBIDDEN'); } } };
const load = name => loadTypescriptModule(path.join(root, name), overrides);
const service = load('lib/wecom/installed-recovery.ts');
const authorizationService = load('lib/wecom/authorization-service.ts');
const secret = load('lib/wecom/secret-store.ts');
const sessions = load('lib/wecom/admin-verification-session.ts');
const hash = value => createHash('sha256').update(value).digest('hex');
let actorBase;
const checks = [];
async function check(name, fn) {
  try { await fn(); checks.push({ name, status: 'PASS' }); }
  catch (error) { checks.push({ name, status: 'FAIL', code: /^([A-Z_]+|P\d{4})$/.test(error.message) ? error.message : error.code || error.name }); }
  process.stdout.write(JSON.stringify(checks.at(-1)) + '\n');
}
async function fixture(name) {
  const enterprise = await db.enterprise.create({ data: { name: 'Synthetic company' } });
  const corpId = `corp-${enterprise.id}`;
  const impersonation = await db.platformImpersonationSession.create({ data: { platformAdminId: actorBase.platformAdminId, enterpriseId: enterprise.id } });
  const actor = { ...actorBase, enterpriseId: enterprise.id, enterpriseName: enterprise.name, impersonationId: impersonation.id };
  const cancelledAt = new Date(Date.now() - 120000);
  await db.wecomAuthorization.create({ data: { suiteId, corpId, enterpriseId: enterprise.id, permanentCodeCiphertext: secret.encryptWecomCredential('synthetic-old'),
    agentId: '1000002', authorizationStatus: 'cancelled', authorizedAt: new Date(Date.now() - 200000), cancelledAt } });
  await db.wecomAuthorizationNotification.create({ data: { eventKey: `cancel-${name}`, suiteId, corpId, eventType: 'cancel_auth',
    providerEventAt: new Date(Math.floor(cancelledAt.getTime() / 1000) * 1000), receivedAt: cancelledAt, status: 'completed' } });
  for (let i = 0; i < 2; i++) await db.wecomTenantBindingIntent.create({ data: { stateHash: `guard-${name}-${i}`, suiteId,
    enterpriseId: enterprise.id, platformAdminId: actor.platformAdminId, impersonationId: actor.impersonationId,
    outcome: 'test_pending', expiresAt: cancelledAt } });
  for (let i = 0; i < 12; i++) await db.wecomAuthorizationAttempt.create({ data: {
    authCodeHash: hash(`${name}-${i}`), suiteId, corpId, corpName: enterprise.name, agentId: null, status: 'exchanged',
    permanentCodeCiphertext: secret.encryptWecomCredential(`synthetic-current-${i}`), expiresAt: new Date(Date.now() - 50000),
    createdAt: new Date(Date.now() - 60000 + i) } });
  const user = await db.user.create({ data: { enterpriseId: enterprise.id, name: 'Synthetic employee', email: `${enterprise.id}@test.invalid`, role: 'sales' } });
  await db.wecomEmployeeBinding.create({ data: { suiteId, corpId, enterpriseId: enterprise.id, wecomUserId: `member-${name}`, userId: user.id } });
  const pack = await db.businessPack.create({ data: { id: `pack-${enterprise.id}`, enterpriseId: enterprise.id, name: 'Synthetic pack' } });
  await db.customer.create({ data: { enterpriseId: enterprise.id, businessPackId: pack.id, name: 'Synthetic customer', contact: 'synthetic',
    stage: 'followup', coreNeed: 'retain', obstacle: 'retain', stakeholderRead: 'retain', lastCommunication: 'retain', risk: 'retain', opportunity: 'retain', nextAction: 'retain' } });
  const target = await service.installedRecoveryTarget(actor);
  const id = sessions.createAdminVerification(target, 'synthetic-cookie');
  const item = sessions.claimAdminOAuth(id, id, 'synthetic-cookie', enterprise.id, `synthetic-code-${name}`);
  const before = await snapshot({ actor, corpId });
  await service.verifyInstalledAdministrator(item, `synthetic-code-${name}`);
  assert.deepEqual(await snapshot({ actor, corpId }), before, 'identity verification must not write');
  return { actor, corpId, item, before };
}
async function snapshot(f) {
  return { auth: await db.wecomAuthorization.findUnique({ where: { suiteId_corpId: { suiteId, corpId: f.corpId } } }),
    attempts: await db.wecomAuthorizationAttempt.findMany({ where: { suiteId, corpId: f.corpId }, orderBy: { authCodeHash: 'asc' } }),
    intents: await db.wecomTenantBindingIntent.findMany({ where: { enterpriseId: f.actor.enterpriseId }, orderBy: { stateHash: 'asc' } }),
    bindings: await db.wecomEmployeeBinding.findMany({ where: { enterpriseId: f.actor.enterpriseId } }),
    users: await db.user.findMany({ where: { enterpriseId: f.actor.enterpriseId } }),
    customers: await db.customer.findMany({ where: { enterpriseId: f.actor.enterpriseId } }) };
}
const recover = f => { sessions.claimAdminRecovery(f.item); return service.recoverInstalledAuthorization(f.item, f.actor); };
const cancel = (f, second = Math.floor(Date.now() / 1000)) => authorizationService.cancelAuthorization(
  `<xml><SuiteId>${suiteId}</SuiteId><InfoType>cancel_auth</InfoType><AuthCorpId>${f.corpId}</AuthCorpId><TimeStamp>${second}</TimeStamp></xml>`);
async function main() {
  assert.equal(await db.wecomSuiteCredential.count(), 0, 'ISOLATED_EMPTY_DATABASE_REQUIRED');
  await db.wecomSuiteCredential.create({ data: { suiteId, suiteTicketCiphertext: 'synthetic-unused', ticketUpdatedAt: new Date() } });
  const passwordHash = await load('lib/auth/production-credentials.ts').hashUserPassword(randomBytes(24).toString('hex'));
  const identity = await db.unifiedUser.create({ data: { name: 'Synthetic platform admin', email: 'recovery-admin@test.invalid', passwordHash } });
  const admin = await db.platformAdmin.create({ data: { identityId: identity.id, name: identity.name, email: identity.email, passwordHash } });
  actorBase = { identityId: identity.id, platformAdminId: admin.id };
  const unrelated = await fixture('unrelated');
  await check('VERIFICATION_READ_ONLY_AND_EXPLICIT_CONFIRMATION_REQUIRED', async () => {
    const f = await fixture('readonly');
    await assert.rejects(service.recoverInstalledAuthorization(f.item, f.actor), /CONFIRMATION_INVALID/);
    assert.deepEqual(await snapshot(f), f.before);
  });
  await check('RECOVERY_PRESERVES_12_ATTEMPTS_GUARDS_BINDINGS_AND_CANCELLED_AUDIT', async () => {
    const f = await fixture('normal'); await recover(f);
    const after = await snapshot(f);
    assert.equal(after.auth.authorizationStatus, 'active'); assert.equal(after.auth.agentId, '1000014');
    assert.deepEqual({ ...after, auth: f.before.auth }, f.before);
    const audit = await db.accountAuditEvent.findFirstOrThrow({ where: { enterpriseId: f.actor.enterpriseId, action: service.INSTALLED_RECOVERY_ACTION } });
    const evidence = JSON.parse(secret.decryptWecomCredential(audit.metadata.encryptedEvidence));
    assert.deepEqual(evidence.previousAuthorization, JSON.parse(JSON.stringify(f.before.auth)));
    assert.equal(evidence.previousAuthorization.agentId, '1000002'); assert.equal(evidence.previousAuthorization.authorizationStatus, 'cancelled');
    f.item.phase = 'recovering'; await service.recoverInstalledAuthorization(f.item, f.actor);
    assert.equal(await db.accountAuditEvent.count({ where: { enterpriseId: f.actor.enterpriseId } }), 1);
  });
  await check('EXPIRED_OAUTH_PROOF_REJECTED', async () => {
    const f = await fixture('expired'); f.item.expiresAt = Date.now() - 1;
    assert.throws(() => sessions.claimAdminRecovery(f.item)); assert.deepEqual(await snapshot(f), f.before);
  });
  await check('WRONG_TENANT_ACTOR_REJECTED', async () => {
    const f = await fixture('tenant'); sessions.claimAdminRecovery(f.item);
    await assert.rejects(service.recoverInstalledAuthorization(f.item, unrelated.actor), /CONFIRMATION_INVALID/);
    assert.deepEqual(await snapshot(f), f.before);
  });
  await check('CREDENTIAL_CHANGED_AFTER_VERIFICATION_REJECTED', async () => {
    const f = await fixture('credential');
    await db.wecomAuthorizationAttempt.update({ where: { authCodeHash: f.item.target.attemptHash }, data: { status: 'completed' } });
    await assert.rejects(recover(f), /CREDENTIAL_CHANGED/);
    assert.equal((await snapshot(f)).auth.authorizationStatus, 'cancelled');
  });
  await check('CONCURRENT_CANCEL_DURING_OFFICIAL_RECHECK_WINS', async () => {
    const f = await fixture('concurrent-cancel');
    let entered, release;
    const started = new Promise(r => { entered = r; }); const gate = new Promise(r => { release = r; });
    holdProof = async () => { entered(); await gate; };
    const running = recover(f); const result = running.then(() => null, e => e);
    await started; await cancel(f); release(); holdProof = null;
    assert.match((await result).message, /RECOVERY_CANCELLED/);
    assert.equal((await snapshot(f)).auth.authorizationStatus, 'cancelled');
    assert.equal(await db.accountAuditEvent.count({ where: { enterpriseId: f.actor.enterpriseId } }), 0);
  });
  await check('SAME_SECOND_CANCEL_AFTER_RECOVERY_WINS', async () => {
    const f = await fixture('same-second'); await recover(f);
    await cancel(f, Math.floor(f.item.confirmedAt / 1000));
    assert.equal((await snapshot(f)).auth.authorizationStatus, 'cancelled');
    assert.equal(await service.installedRecoveryStillActive(f.item), false);
  });
  await check('OLDER_CANCEL_CANNOT_UNDO_AUDITED_RECOVERY', async () => {
    const f = await fixture('older-cancel'); await recover(f);
    await cancel(f, Math.floor(f.item.confirmedAt / 1000) - 1);
    assert.equal((await snapshot(f)).auth.authorizationStatus, 'active');
  });
  await check('DELAYED_OLD_NOTIFICATION_PRESERVES_EXCHANGED_EVIDENCE', async () => {
    const f = await fixture('old-notification');
    const attempt = await db.wecomAuthorizationAttempt.findUniqueOrThrow({ where: { authCodeHash: f.item.target.attemptHash } });
    const eventKey = 'delayed-create-after-recovery';
    await db.wecomAuthorizationNotification.create({ data: { eventKey, suiteId, corpId: f.corpId,
      eventType: 'create_auth', authCodeHash: attempt.authCodeHash, status: 'pending', providerEventAt: attempt.createdAt } });
    await recover(f);
    assert.equal(await authorizationService.resumeWecomAuthorizationNotification(eventKey), 'superseded');
    assert.deepEqual(await db.wecomAuthorizationAttempt.findUnique({ where: { authCodeHash: attempt.authCodeHash } }), attempt);
    assert.equal((await snapshot(f)).auth.authorizationStatus, 'active');
  });
  await check('CONCURRENT_DISTINCT_CONFIRMATIONS_ONE_COMMIT', async () => {
    const f = await fixture('concurrent'); const second = { ...f.item, id: randomBytes(48).toString('hex') };
    sessions.claimAdminRecovery(f.item); sessions.claimAdminRecovery(second);
    const results = await Promise.allSettled([service.recoverInstalledAuthorization(f.item, f.actor), service.recoverInstalledAuthorization(second, f.actor)]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(await db.accountAuditEvent.count({ where: { enterpriseId: f.actor.enterpriseId } }), 1);
  });
  await check('TRANSACTION_FAILURE_ROLLS_BACK_AUTHORIZATION_AND_AUDIT', async () => {
    const f = await fixture('rollback');
    await db.$executeRawUnsafe(`CREATE FUNCTION recovery_test_abort() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."authorizationStatus" = 'active' THEN RAISE EXCEPTION 'synthetic recovery fault'; END IF; RETURN NEW; END $$`);
    await db.$executeRawUnsafe(`CREATE TRIGGER recovery_test_abort BEFORE UPDATE ON "WecomAuthorization" FOR EACH ROW EXECUTE FUNCTION recovery_test_abort()`);
    try { await assert.rejects(recover(f)); }
    finally { await db.$executeRawUnsafe(`DROP TRIGGER recovery_test_abort ON "WecomAuthorization"`); await db.$executeRawUnsafe(`DROP FUNCTION recovery_test_abort()`); }
    assert.deepEqual(await snapshot(f), f.before);
    assert.equal(await db.accountAuditEvent.count({ where: { enterpriseId: f.actor.enterpriseId } }), 0);
  });
  await check('REVOKED_PLATFORM_SESSION_REJECTED', async () => {
    const f = await fixture('session');
    await db.platformImpersonationSession.update({ where: { id: f.actor.impersonationId }, data: { endedAt: new Date() } });
    await assert.rejects(recover(f), /ACTOR_REVOKED/); assert.deepEqual(await snapshot(f), f.before);
  });
  await check('OTHER_ENTERPRISE_AND_EMPLOYEES_UNCHANGED', async () => assert.deepEqual(await snapshot(unrelated), unrelated.before));
  console.log(JSON.stringify({ suite: 'installed_recovery_postgres', simulatedTencent: true, productionData: false,
    pass: checks.filter(c => c.status === 'PASS').length, fail: checks.filter(c => c.status === 'FAIL').length }));
  if (checks.some(c => c.status === 'FAIL')) process.exitCode = 1;
}
main().catch(error => { console.error(JSON.stringify({ status: 'FAIL', code: error.code || error.name })); process.exitCode = 1; })
  .finally(async () => { await db.$disconnect(); await peer.$disconnect(); });
