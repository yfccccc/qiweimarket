"use strict";

// Owner-authorized, one-time maintenance. Not an application API or general tenant deleter.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { PrismaClient, Prisma } = require("@prisma/client");
const TARGET = "TENANT_001";
const FORMAL = "cmuhz51bl0000ox0rj6jluaqv";
const AUDIT = "maintenance-delete-TENANT_001-v1";
const MEMBERS = ["tenant001-bootstrap-admin", "cmt97yuna0001qp0qp1narbhv"].sort();
const EMAILS = ["cnas-preprod-acceptance@example.invalid", "tenant001-sales-test-only@example.invalid"].sort();
const EXPECTED = { AiUsageEvent: 1, ArsenalItem: 20, BusinessPack: 1, Customer: 1,
  CustomerCategory: 6, CustomerTag: 8, KnowledgeSource: 2, PlatformImpersonationAudit: 9,
  PlatformImpersonationSession: 5, Project: 1, SalesRule: 12, StageOption: 7, User: 2 };
const tenantModels = Prisma.dmmf.datamodel.models.filter(m => m.fields.some(f => f.name === "enterpriseId" && f.kind === "scalar"));
const delegate = name => name[0].toLowerCase() + name.slice(1);
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const requireThat = (condition, code) => { if (!condition) throw new Error(code); };

async function nonTargetSentinel(tx, identityIds, retainedAuditIds) {
  const result = {};
  for (const model of tenantModels.filter(m => m.name !== "AccountAuditEvent")) {
    const rows = await tx[delegate(model.name)].findMany({ where: { enterpriseId: { not: TARGET } } });
    result[model.name] = rows.map(r => JSON.stringify(r)).sort();
  }
  for (const [name, where] of [
    ["Enterprise", { id: { not: TARGET } }], ["UnifiedUser", { id: { notIn: identityIds } }],
    ["PlatformAdmin", {}], ["BattleRecord", { customer: { enterpriseId: { not: TARGET } } }],
    ["AccountAuditEvent", { id: { notIn: [AUDIT, ...retainedAuditIds] }, AND: [
      { OR: [{ actorIdentityId: null }, { actorIdentityId: { notIn: identityIds } }] },
      { OR: [{ targetIdentityId: null }, { targetIdentityId: { notIn: identityIds } }] }
    ] }]
  ]) result[name] = (await tx[delegate(name)].findMany({ where })).map(r => JSON.stringify(r)).sort();
  return digest(result);
}

async function formalSentinel(tx) {
  const enterprise = await tx.enterprise.findUniqueOrThrow({ where: { id: FORMAL } });
  const users = await tx.user.findMany({ where: { enterpriseId: FORMAL }, orderBy: { id: "asc" } });
  const knowledge = await tx.knowledgeSource.findMany({ where: { enterpriseId: FORMAL }, orderBy: { id: "asc" } });
  const customers = await tx.customer.findMany({ where: { enterpriseId: FORMAL }, orderBy: { id: "asc" } });
  requireThat(enterprise.name === "原配精材" && users.length === 2 && customers.length === 1
    && knowledge.filter(k => k.lifecycle === "imported").length === 29, "FORMAL_SENTINEL_CHANGED");
  requireThat(users.some(u => u.email === "5216372@qq.com" && u.role === "admin" && u.enabled), "FORMAL_ADMIN_CHANGED");
  // Values, including hashes, stay in process memory; only a digest is compared, never emitted.
  return digest({ enterprise, users, knowledge, customers });
}

async function inspect(tx) {
  const enterprise = await tx.enterprise.findUnique({ where: { id: TARGET } });
  requireThat(enterprise && enterprise.name === "原配精材", "TARGET_CHANGED_OR_ABSENT");
  const users = await tx.user.findMany({ where: { enterpriseId: TARGET }, orderBy: { id: "asc" } });
  assert.deepEqual(users.map(u => u.id).sort(), MEMBERS, "TARGET_MEMBER_IDS_CHANGED");
  assert.deepEqual(users.map(u => u.email).sort(), EMAILS, "TARGET_MEMBER_EMAILS_CHANGED");
  requireThat(users.every(u => u.name.startsWith("TEST_ONLY=true")), "NON_TEST_MEMBER");
  const identityIds = users.map(u => u.identityId);
  requireThat(identityIds.every(Boolean) && new Set(identityIds).size === 2, "IDENTITY_MAPPING_CHANGED");
  requireThat(await tx.user.count({ where: { identityId: { in: identityIds }, enterpriseId: { not: TARGET } } }) === 0, "SHARED_IDENTITY");
  requireThat(await tx.platformAdmin.count({ where: { identityId: { in: identityIds } } }) === 0, "PLATFORM_IDENTITY");
  const identities = await tx.unifiedUser.findMany({ where: { id: { in: identityIds } } });
  assert.deepEqual(identities.map(i => i.email).sort(), EMAILS, "IDENTITY_EMAIL_CHANGED");
  const counts = {};
  for (const model of tenantModels) {
    counts[model.name] = await tx[delegate(model.name)].count({ where: { enterpriseId: TARGET } });
    requireThat(counts[model.name] === (EXPECTED[model.name] || 0), `TARGET_COUNT_CHANGED:${model.name}`);
  }
  const customer = await tx.customer.findFirstOrThrow({ where: { enterpriseId: TARGET } });
  requireThat(customer.id === "cmtf8hcfe0001mm0qc48hcl4t" && !customer.wecomExternalUserId, "CUSTOMER_CHANGED_OR_WECOM_LINKED");
  requireThat(await tx.battleRecord.count({ where: { customerId: customer.id } }) === 7, "BATTLE_RECORD_COUNT_CHANGED");
  requireThat(await tx.arsenalItem.count({ where: { enterpriseId: TARGET, OR: [{ sourceAssetId: { not: null } }, { reviewedBy: { not: null } }] } }) === 0, "SOURCE_BACKED_ASSET_PRESENT");
  requireThat(await tx.knowledgeSource.count({ where: { enterpriseId: TARGET, lifecycle: { not: "deleted" } } }) === 0, "LIVE_KNOWLEDGE_PRESENT");
  const pack = await tx.businessPack.findFirstOrThrow({ where: { enterpriseId: TARGET } });
  requireThat(await tx.battleRecord.count({ where: { businessPackId: pack.id, customer: { enterpriseId: { not: TARGET } } } }) === 0, "FOREIGN_BATTLE_REFERENCE");
  requireThat(await tx.businessPackRelease.count({ where: { sourceBusinessPackId: pack.id } }) === 0, "RELEASE_REFERENCE_PRESENT");
  const project = await tx.project.findFirstOrThrow({ where: { enterpriseId: TARGET } });
  requireThat(!project.activeReleaseId, "ACTIVE_RELEASE_PRESENT");
  const identityWhere = { OR: [{ actorIdentityId: { in: identityIds } }, { targetIdentityId: { in: identityIds } }] };
  const oldAudits = await tx.accountAuditEvent.findMany({ where: identityWhere });
  requireThat(oldAudits.length === 4 && oldAudits.every(a => !a.enterpriseId || a.enterpriseId === TARGET), "IDENTITY_AUDIT_CHANGED_OR_FOREIGN");
  requireThat(await tx.passwordResetRequest.count({ where: { identityId: { in: identityIds } } }) === 0, "RESET_REQUESTS_CHANGED");
  return { users, identityIds, customerId: customer.id, counts, oldAudits };
}

async function run(db, options = {}) {
  requireThat(options.target === TARGET, "ONLY_TENANT_001_ALLOWED");
  requireThat(!options.commit || /^[a-f0-9]{40}$/.test(options.commit), "INVALID_MAINTENANCE_COMMIT");
  if (options.execute) requireThat(options.commit && options.backupVerified === true, "COMMIT_AND_VERIFIED_BACKUP_REQUIRED");
  return db.$transaction(async tx => {
    const before = await formalSentinel(tx);
    const existingAudit = await tx.accountAuditEvent.findUnique({ where: { id: AUDIT } });
    if (!await tx.enterprise.findUnique({ where: { id: TARGET } })) {
      requireThat(existingAudit?.action === "TEST_TENANT_PERMANENTLY_DELETED", "ABSENT_WITHOUT_DELETION_AUDIT");
      requireThat(await tx.user.count({ where: { id: { in: MEMBERS } } }) === 0
        && await tx.unifiedUser.count({ where: { email: { in: EMAILS } } }) === 0, "DELETION_RESIDUE");
      for (const model of tenantModels) requireThat(await tx[delegate(model.name)].count({ where: { enterpriseId: TARGET } }) === 0, `RESIDUE:${model.name}`);
      return { status: "ALREADY_DELETED", auditId: AUDIT, formal: { members: 2, imported: 29, customers: 1 } };
    }
    requireThat(!existingAudit, "AUDIT_COLLISION");
    const actor = await tx.platformAdmin.findUnique({ where: { email: "10174426@qq.com" }, include: { identity: true } });
    requireThat(actor?.enabled && actor.identity?.enabled, "AUTHORIZED_PLATFORM_ACTOR_UNAVAILABLE");
    const state = await inspect(tx);
    if (!options.execute) return { status: "DRY_RUN_PASS", target: TARGET, counts: state.counts, battleRecords: 7, exclusiveIdentities: 2 };
    // Compare affected tables only; never emit non-target account or business contents.
    const protectedBefore = await nonTargetSentinel(tx, state.identityIds, state.oldAudits.map(a => a.id));
    // This write locks the target row; serializable isolation rejects concurrent target changes.
    await tx.enterprise.update({ where: { id: TARGET }, data: { enterpriseStatus: "disabled" } });
    const revoked = await tx.platformImpersonationSession.updateMany({ where: { enterpriseId: TARGET, endedAt: null }, data: { endedAt: new Date() } });
    await tx.user.updateMany({ where: { enterpriseId: TARGET }, data: { enabled: false, authVersion: { increment: 1 } } });
    await tx.unifiedUser.updateMany({ where: { id: { in: state.identityIds } }, data: { enabled: false, authVersion: { increment: 1 } } });
    await tx.battleRecord.deleteMany({ where: { customerId: state.customerId, customer: { enterpriseId: TARGET } } });
    await tx.customer.deleteMany({ where: { enterpriseId: TARGET, id: state.customerId } });
    if (options.afterCustomerDelete) await options.afterCustomerDelete(); // Isolated rollback test only, not exposed by CLI.
    for (const model of ["KnowledgeSource", "ArsenalItem", "CustomerCategory", "CustomerTag", "SalesRule", "StageOption", "AiUsageEvent", "PlatformImpersonationAudit", "PlatformImpersonationSession", "BusinessPack", "Project"]) {
      const result = await tx[delegate(model)].deleteMany({ where: { enterpriseId: TARGET } });
      requireThat(result.count === EXPECTED[model], `DELETE_COUNT_MISMATCH:${model}`);
    }
    // Preserve existing security history while removing FKs to deleted test identities.
    for (const audit of state.oldAudits) {
      await tx.accountAuditEvent.update({ where: { id: audit.id }, data: {
        ...(state.identityIds.includes(audit.actorIdentityId) ? { actorIdentityId: null } : {}),
        ...(state.identityIds.includes(audit.targetIdentityId) ? { targetIdentityId: null } : {})
      } });
    }
    requireThat((await tx.user.deleteMany({ where: { enterpriseId: TARGET, id: { in: MEMBERS } } })).count === 2, "MEMBER_DELETE_COUNT");
    requireThat((await tx.unifiedUser.deleteMany({ where: { id: { in: state.identityIds } } })).count === 2, "IDENTITY_DELETE_COUNT");
    await tx.enterprise.delete({ where: { id: TARGET } });
    await tx.accountAuditEvent.create({ data: {
      id: AUDIT, actorIdentityId: actor.identityId, enterpriseId: null, targetIdentityId: null,
      action: "TEST_TENANT_PERMANENTLY_DELETED", outcome: "SUCCESS",
      metadata: { targetTenantId: TARGET, maintenanceCommit: options.commit, authorization: "Owner explicitly authorized TENANT_001 deletion", deletedMemberIds: MEMBERS,
        deletedIdentityIds: state.identityIds, counts: state.counts, battleRecords: 7, revokedSessions: revoked.count, retainedAccountAuditIds: state.oldAudits.map(a => a.id) }
    } });
    for (const model of tenantModels) requireThat(await tx[delegate(model.name)].count({ where: { enterpriseId: TARGET } }) === 0, `RESIDUE:${model.name}`);
    requireThat(await formalSentinel(tx) === before, "FORMAL_DATA_CHANGED");
    requireThat(await nonTargetSentinel(tx, state.identityIds, state.oldAudits.map(a => a.id)) === protectedBefore, "NON_TARGET_DATA_CHANGED");
    return { status: "DELETED", target: TARGET, auditId: AUDIT, revokedSessions: revoked.count, nonTargetData: "UNCHANGED", formal: { members: 2, imported: 29, customers: 1 } };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10000, timeout: 60000 });
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const allowed = new Set(["--dry-run", "--execute", "--target=TENANT_001", "--backup-verified"]);
  requireThat(args.every(a => allowed.has(a) || /^--commit=[a-f0-9]{40}$/.test(a)), "UNSUPPORTED_ARGUMENT");
  requireThat(args.includes("--dry-run") !== args.includes("--execute"), "SELECT_ONE_MODE");
  const url = new URL(process.env.DATABASE_URL || "");
  url.searchParams.set("connection_limit", "1");
  const db = new PrismaClient({ datasources: { db: { url: url.toString() } }, log: [] });
  run(db, { target: args.includes("--target=TENANT_001") ? TARGET : null, execute: args.includes("--execute"), backupVerified: args.includes("--backup-verified"), commit: args.find(a => a.startsWith("--commit="))?.slice(9) })
    .then(result => console.log(JSON.stringify(result)))
    .catch(error => { console.error(JSON.stringify({ status: "FAILED_ROLLED_BACK", code: error.code || (error.message?.match(/^[A-Z_]+(?::[A-Za-z]+)?$/) ? error.message : "MAINTENANCE_FAILED" ) })); process.exitCode = 1; })
    .finally(() => db.$disconnect());
}
module.exports = { run, TARGET, FORMAL, AUDIT, EXPECTED, MEMBERS, EMAILS };
