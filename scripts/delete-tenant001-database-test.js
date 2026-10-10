"use strict";
const assert = require("node:assert/strict");
const { PrismaClient, Prisma } = require("@prisma/client");
const { randomBytes } = require("node:crypto");
const { run, TARGET, FORMAL, AUDIT, MEMBERS, EMAILS } = require("./delete-tenant001");
const url = new URL(process.env.DATABASE_URL || "");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.port, "55439");
assert.equal(url.pathname, "/marketclaw_tenant001_delete_test");
const db = new PrismaClient({ log: [] });
const options = { target: TARGET, execute: true, commit: "a".repeat(40), backupVerified: true };
const customerFields = { name: "TEST_ONLY", contact: "TEST_ONLY", stage: "test", coreNeed: "test", obstacle: "test", stakeholderRead: "test", lastCommunication: "test", risk: "test", opportunity: "test", nextAction: "test" };
async function snapshot() {
  const value = {};
  for (const model of Prisma.dmmf.datamodel.models) {
    const rows = await db[model.name[0].toLowerCase() + model.name.slice(1)].findMany();
    value[model.name] = rows.map(r => JSON.stringify(r)).sort();
  }
  return value;
}
async function seed() {
  assert.equal(await db.enterprise.count(), 0, "requires fresh isolated database");
  for (const id of [TARGET, FORMAL, "UNRELATED_TEST_TENANT"]) {
    await db.enterprise.create({ data: { id, name: id === "UNRELATED_TEST_TENANT" ? "Unrelated sentinel" : "原配精材" } });
    await db.project.create({ data: { id: `${id}-project`, enterpriseId: id, name: "TEST_ONLY", key: "test" } });
    await db.businessPack.create({ data: { id: `${id}-pack`, enterpriseId: id, name: "TEST_ONLY" } });
    await db.customer.create({ data: { ...customerFields, id: id === TARGET ? "cmtf8hcfe0001mm0qc48hcl4t" : `${id}-customer`, enterpriseId: id, businessPackId: `${id}-pack` } });
  }
  await db.unifiedUser.create({ data: { id: "platform-identity", name: "TEST_ONLY platform", email: "10174426@qq.com", passwordHash: "not-a-login-hash" } });
  await db.platformAdmin.create({ data: { id: "platform-admin", identityId: "platform-identity", name: "TEST_ONLY platform", email: "10174426@qq.com", passwordHash: ["pbkdf2-sha256", "310000", randomBytes(16).toString("base64url"), randomBytes(32).toString("base64url")].join("$") } });
  for (let i = 0; i < 2; i++) {
    await db.unifiedUser.create({ data: { id: `target-identity-${i}`, name: "TEST_ONLY=true fixture", email: EMAILS[i], passwordHash: "not-a-login-hash" } });
    await db.user.create({ data: { id: MEMBERS[i], enterpriseId: TARGET, identityId: `target-identity-${i}`, name: "TEST_ONLY=true fixture", email: EMAILS[i], role: i === 0 ? "admin" : "sales" } });
    await db.user.create({ data: { id: `formal-member-${i}`, enterpriseId: FORMAL, name: "TEST_ONLY formal sentinel", email: i === 0 ? "5216372@qq.com" : "formal-test@example.invalid", role: i === 0 ? "admin" : "sales" } });
  }
  for (let i = 0; i < 4; i++) await db.accountAuditEvent.create({ data: { id: `old-audit-${i}`, actorIdentityId: i === 0 ? "target-identity-0" : "platform-identity", targetIdentityId: "target-identity-1", action: "TEST_ONLY", outcome: "SUCCESS" } });
  for (let i = 0; i < 5; i++) await db.platformImpersonationSession.create({ data: { id: `target-session-${i}`, enterpriseId: TARGET, platformAdminId: "platform-admin", endedAt: i === 0 ? null : new Date() } });
  await db.platformImpersonationSession.create({ data: { id: "foreign-session", enterpriseId: "UNRELATED_TEST_TENANT", platformAdminId: "platform-admin" } });
  for (let i = 0; i < 9; i++) await db.platformImpersonationAudit.create({ data: { enterpriseId: TARGET, platformAdminId: "platform-admin", impersonationId: "target-session-0", action: "TEST_ONLY" } });
  for (const [model, count, fields] of [
    ["arsenalItem", 20, { businessPackId: `${TARGET}-pack`, title: "TEST_ONLY", category: "test", description: "test", script: "test" }],
    ["customerCategory", 6, {}], ["customerTag", 8, {}],
    ["salesRule", 12, { ruleType: "test", content: "TEST_ONLY" }], ["stageOption", 7, {}]
  ]) for (let i = 0; i < count; i++) await db[model].create({ data: { enterpriseId: TARGET, ...fields, ...(["customerCategory", "customerTag"].includes(model) ? { name: `TEST_ONLY-${i}` } : {}), ...(model === "stageOption" ? { value: `test-${i}`, label: "TEST_ONLY" } : {}) } });
  await db.aiUsageEvent.create({ data: { enterpriseId: TARGET, feature: "test", provider: "test", model: "test", tokenStatus: "unknown", latencyMs: 0, status: "test", operationSource: "test" } });
  for (const [id, count] of [[TARGET, 2], [FORMAL, 29]]) for (let i = 0; i < count; i++) await db.knowledgeSource.create({ data: {
    enterpriseId: id, projectId: `${id}-project`, name: `TEST_ONLY-${i}`, type: "text", storageRef: "test-only", fileSizeBytes: 1, contentHash: `test-${i}`, normalizedText: "TEST_ONLY", lifecycle: id === TARGET ? "deleted" : "imported"
  } });
  for (let i = 0; i < 7; i++) await db.battleRecord.create({ data: { customerId: "cmtf8hcfe0001mm0qc48hcl4t", businessPackId: `${TARGET}-pack`, operator: "TEST_ONLY", originalCommunication: "test", analysisJson: "{}", finalReply: "test", arsenalIdsJson: "[]", actionTaken: "test", nextAction: "test" } });
}
async function main() {
  await seed();
  const initial = await snapshot();
  assert.equal((await run(db, { target: TARGET })).status, "DRY_RUN_PASS");
  assert.deepEqual(await snapshot(), initial, "dry run writes nothing");
  await assert.rejects(run(db, { ...options, target: FORMAL }), /ONLY_TENANT_001_ALLOWED/);
  await assert.rejects(run(db, { ...options, afterCustomerDelete: () => { throw new Error("TEST_INJECTED_FAILURE"); } }), /TEST_INJECTED_FAILURE/);
  assert.deepEqual(await snapshot(), initial, "failure rolls back ALL data, sessions, account versions and audit");
  await db.user.create({ data: { id: "shared-user", identityId: "target-identity-0", enterpriseId: "UNRELATED_TEST_TENANT", name: "TEST_ONLY", email: "shared@example.invalid", role: "sales" } });
  await assert.rejects(run(db, options), /SHARED_IDENTITY/);
  await db.user.delete({ where: { id: "shared-user" } });
  await db.knowledgeSource.updateMany({ where: { enterpriseId: TARGET }, data: { lifecycle: "imported" } });
  await assert.rejects(run(db, options), /LIVE_KNOWLEDGE_PRESENT/);
  await db.knowledgeSource.updateMany({ where: { enterpriseId: TARGET }, data: { lifecycle: "deleted" } });
  const before = await snapshot();
  const result = await run(db, options);
  assert.equal(result.status, "DELETED");
  assert.equal(result.revokedSessions, 1);
  assert.equal(await db.enterprise.count({ where: { id: TARGET } }), 0);
  assert.equal(await db.user.count({ where: { id: { in: MEMBERS } } }), 0);
  assert.equal(await db.unifiedUser.count({ where: { email: { in: EMAILS } } }), 0);
  const audit = await db.accountAuditEvent.findUniqueOrThrow({ where: { id: AUDIT } });
  assert.equal(audit.enterpriseId, null);
  assert.equal(audit.actorIdentityId, "platform-identity");
  const after = await snapshot();
  for (const [model, rows] of Object.entries(before)) {
    if (model === "AccountAuditEvent") continue;
    const keep = rows.filter(row => {
      const r = JSON.parse(row);
      return r.enterpriseId ? r.enterpriseId !== TARGET : model === "Enterprise" ? r.id !== TARGET : model === "UnifiedUser" ? !r.id.startsWith("target-identity-") : model !== "BattleRecord";
    });
    assert.deepEqual(after[model], keep, `${model}: non-target content unchanged`);
  }
  assert.equal(await db.accountAuditEvent.count({ where: { id: { startsWith: "old-audit-" } } }), 4, "original security history retained");
  assert.equal((await run(db, options)).status, "ALREADY_DELETED");
  console.log(JSON.stringify({ targetDelete: "PASS", nonTargetPreservation: "PASS_ALL_MODELS", rollback: "PASS_FULL_SNAPSHOT", nonTargetRefusal: "PASS", sharedIdentityRefusal: "PASS", liveKnowledgeRefusal: "PASS", auditSurvival: "PASS", sessionScope: "PASS", repeat: "PASS" }));
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
