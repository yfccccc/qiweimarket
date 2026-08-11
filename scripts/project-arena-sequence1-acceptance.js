const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const schemaPath = path.join(root, "prisma", "schema.prisma");
const migrationNames = [
  "20260811113000_project_arena_sequence1_contract",
  "20260811143000_project_arena_sequence1_isolation_hardening",
  "20260811150000_project_arena_sequence1_suite_hash_hardening",
  "20260811153000_project_arena_sequence1_evidence_immutability"
];
const migrationPaths = migrationNames.map(name => path.join(root, "prisma", "migrations", name, "migration.sql"));
const canonical = loadTypescriptModule(path.join(root, "lib", "arena", "canonical-snapshot.ts"));
const repository = loadTypescriptModule(path.join(root, "lib", "arena", "project-arena-repository.ts"));
const prisma = new PrismaClient();

function assertLocalDatabaseTarget() {
  const rawUrl = String(process.env.DATABASE_URL || "");
  assert.notEqual(process.env.NODE_ENV, "production", "Sequence 1 acceptance cannot run in production");
  let databaseUrl;
  assert.doesNotThrow(() => { databaseUrl = new URL(rawUrl); }, "DATABASE_URL must be a valid URL");
  assert.ok(["postgres:", "postgresql:"].includes(databaseUrl.protocol), "Sequence 1 acceptance requires PostgreSQL");
  assert.equal(databaseUrl.hostname, "127.0.0.1", "Sequence 1 acceptance requires the approved local host");
  assert.equal(databaseUrl.port, "55432", "Sequence 1 acceptance requires the approved local port");
  assert.equal(databaseUrl.pathname, "/marketclaw_core", "Sequence 1 acceptance requires the approved local database");
}

async function historicalBusinessFingerprint() {
  const [packs, customers, arsenal, phrases, records] = await Promise.all([
    prisma.businessPack.findMany({
      where: { id: { in: ["bp-sales-sample", "bp-cnas-sample"] } },
      orderBy: { id: "asc" },
      select: { id: true, enterpriseId: true, name: true, enabled: true }
    }),
    prisma.customer.findMany({
      where: { businessPackId: { in: ["bp-sales-sample", "bp-cnas-sample"] } },
      orderBy: { id: "asc" },
      select: {
        id: true, enterpriseId: true, businessPackId: true, name: true, contact: true, stage: true,
        coreNeed: true, obstacle: true, stakeholderRead: true, lastCommunication: true, risk: true,
        opportunity: true, nextAction: true, nextFollowUpAt: true
      }
    }),
    prisma.arsenalItem.findMany({
      where: { businessPackId: { in: ["bp-sales-sample", "bp-cnas-sample"] } },
      orderBy: { id: "asc" },
      select: {
        id: true, enterpriseId: true, businessPackId: true, title: true, category: true,
        description: true, script: true, contentJson: true, status: true
      }
    }),
    prisma.replyPhrase.findMany({
      where: { businessPackId: { in: ["bp-sales-sample", "bp-cnas-sample"] } },
      orderBy: { id: "asc" },
      select: { id: true, enterpriseId: true, businessPackId: true, title: true, content: true, enabled: true }
    }),
    prisma.battleRecord.findMany({
      where: { businessPackId: { in: ["bp-sales-sample", "bp-cnas-sample"] } },
      orderBy: { id: "asc" },
      select: {
        id: true, customerId: true, businessPackId: true, operator: true, originalCommunication: true,
        analysisJson: true, finalReply: true, arsenalIdsJson: true, actionTaken: true, nextAction: true,
        followUpAt: true, createdAt: true
      }
    })
  ]);
  return canonical.hashCanonical({ packs, customers, arsenal, phrases, records });
}

function assertStaticContract() {
  const schema = fs.readFileSync(schemaPath, "utf8");
  const [migration, hardeningMigration, suiteHashMigration, evidenceMigration] = migrationPaths.map(file => fs.readFileSync(file, "utf8"));
  for (const model of ["Project", "BusinessPack", "KnowledgeSource", "ArenaSuite", "ArenaCase", "ArenaRun", "ArenaResult", "BusinessPackRelease"]) {
    assert.match(schema, new RegExp(`model ${model} \\{`), `missing ${model} model`);
  }
  const businessPackBlock = schema.match(/model BusinessPack \{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(businessPackBlock, /projectId\s+String\?/);
  assert.match(businessPackBlock, /revision\s+Int\?/);
  assert.match(businessPackBlock, /lifecycle\s+String\?/);
  assert.match(businessPackBlock, /configJson\s+Json\?/);
  const arenaCaseBlock = schema.match(/model ArenaCase \{[\s\S]*?\n\}/)?.[0] || "";
  assert.doesNotMatch(arenaCaseBlock, /customerId|Customer/, "ArenaCase must not reference a production Customer");
  assert.match(migration, /BusinessPack_candidate_guard_check/);
  assert.equal(
    crypto.createHash("sha256").update(migration).digest("hex"),
    "40c11c1366ff2d4bb47236357316460607574b17212cdb48f6157e6b28eab8ef",
    "the already-applied Sequence 1 migration must remain byte-identical"
  );
  assert.doesNotMatch(migration, /^\s*(UPDATE|DELETE\s+FROM|DROP|TRUNCATE|INSERT\s+INTO)\b/im, "Sequence 1 migration must not rewrite or delete rows");
  assert.match(migration, /ADD COLUMN "projectId" TEXT/);
  assert.doesNotMatch(migration, /ALTER COLUMN .* SET NOT NULL/, "new BusinessPack compatibility fields must remain nullable");
  assert.match(hardeningMigration, /requires empty Arena tables and no Project Candidate rows/);
  assert.match(hardeningMigration, /BusinessPack_shape_guard_check/);
  assert.match(hardeningMigration, /Project_activeReleaseId_id_enterpriseId_fkey/);
  assert.match(hardeningMigration, /ArenaRun_businessPackId_projectId_enterpriseId_businessPac_fkey/);
  assert.match(hardeningMigration, /ArenaResult_arenaCaseId_projectId_enterpriseId_fkey/);
  assert.doesNotMatch(hardeningMigration, /^\s*(UPDATE|DELETE\s+FROM|INSERT\s+INTO|DROP\s+(TABLE|COLUMN)|TRUNCATE)\b/im, "hardening migration must not rewrite rows or remove schema data");
  assert.match(suiteHashMigration, /ArenaRun_suiteId_projectId_enterpriseId_suiteHash_fkey/);
  assert.doesNotMatch(suiteHashMigration, /^\s*(UPDATE|DELETE\s+FROM|INSERT\s+INTO|DROP\s+(TABLE|COLUMN)|TRUNCATE)\b/im, "suite hash migration must not rewrite rows or remove schema data");
  assert.match(evidenceMigration, /ArenaResult_arenaCaseId_projectId_enterpriseId_suiteId_fkey/);
  assert.match(evidenceMigration, /ON DELETE RESTRICT ON UPDATE RESTRICT/);
  assert.doesNotMatch(evidenceMigration, /^\s*(UPDATE|DELETE\s+FROM|INSERT\s+INTO|DROP\s+(TABLE|COLUMN)|TRUNCATE)\b/im, "evidence migration must not rewrite rows or remove schema data");
  const seed = fs.readFileSync(path.join(root, "prisma", "seed.js"), "utf8");
  assert.doesNotMatch(seed, /original-materials-pilot|ArenaCase|BusinessPackRelease/, "seed must not auto-load Arena pilot fixtures");
}

async function createProject(tx, id, enterpriseId = "enterprise-local") {
  return tx.project.create({ data: { id, enterpriseId, key: id, name: id } });
}

async function createCandidate(tx, { id, projectId, enterpriseId = "enterprise-local", revision = 1 }) {
  const configJson = { synthetic: true, candidateKey: id };
  return tx.businessPack.create({
    data: {
      id,
      enterpriseId,
      projectId,
      name: id,
      enabled: false,
      revision,
      lifecycle: "draft",
      configJson,
      contentHash: canonical.hashCanonical(configJson)
    }
  });
}

async function createSuite(tx, { id, projectId, enterpriseId = "enterprise-local", revision = 1 }) {
  return tx.arenaSuite.create({
    data: { id, enterpriseId, projectId, name: id, revision, contentHash: canonical.hashCanonical({ id }) }
  });
}

async function createCase(tx, { id, suiteId, projectId, enterpriseId = "enterprise-local" }) {
  return tx.arenaCase.create({
    data: {
      id,
      enterpriseId,
      projectId,
      suiteId,
      input: "synthetic only",
      syntheticContext: { syntheticCustomerKey: id },
      contentHash: canonical.hashCanonical({ id })
    }
  });
}

async function createRun(tx, {
  id,
  projectId,
  candidate,
  suite,
  enterpriseId = "enterprise-local",
  revision = candidate.revision,
  hash = candidate.contentHash,
  suiteHash = suite.contentHash
}) {
  return tx.arenaRun.create({
    data: {
      id,
      enterpriseId,
      projectId,
      businessPackId: candidate.id,
      businessPackRevision: revision,
      businessPackHash: hash,
      knowledgeConfigHash: canonical.hashCanonical([]),
      suiteId: suite.id,
      suiteHash,
      caseSetSnapshotJson: [],
      caseSetHash: canonical.hashCanonical([]),
      modelRuntimeSnapshot: { adapter: "local-rules" },
      modelRuntimeHash: canonical.hashCanonical({ adapter: "local-rules" })
    }
  });
}

async function assertConstraintRejected(work, message, expectedConstraint) {
  await assert.rejects(
    prisma.$transaction(work),
    error => {
      const diagnostic = `${error?.name || "Error"} ${error?.code || ""}: ${error?.message || String(error)}`;
      const rejectedByDatabaseContract = /constraint|foreign key|violates check|23503|23514|P2003|检查约束|外键/i.test(diagnostic);
      const expectedContractMatched = !expectedConstraint || expectedConstraint.test(diagnostic);
      if (!rejectedByDatabaseContract || !expectedContractMatched) console.error(diagnostic);
      return rejectedByDatabaseContract && expectedContractMatched;
    },
    message
  );
}

async function assertDatabaseConstraints(suffix) {
  await assertConstraintRejected(async tx => {
    const projectId = `test-project-candidate-enabled-${suffix}`;
    await createProject(tx, projectId);
    const configJson = { synthetic: true };
    await tx.businessPack.create({
      data: {
        id: `test-candidate-enabled-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId,
        name: "Invalid enabled Candidate",
        enabled: true,
        revision: 1,
        lifecycle: "draft",
        configJson,
        contentHash: canonical.hashCanonical(configJson)
      }
    });
  }, "database must reject an enabled Project Candidate");

  await assertConstraintRejected(async tx => {
    const otherEnterpriseId = `test-enterprise-candidate-${suffix}`;
    const projectId = `test-project-candidate-enterprise-${suffix}`;
    await tx.enterprise.create({ data: { id: otherEnterpriseId, name: otherEnterpriseId } });
    await createProject(tx, projectId);
    await createCandidate(tx, {
      id: `test-candidate-enterprise-mismatch-${suffix}`,
      projectId,
      enterpriseId: otherEnterpriseId
    });
  }, "database must reject a Candidate whose enterprise differs from its Project");

  await assertConstraintRejected(async tx => {
    const configJson = { synthetic: true, orphan: true };
    await tx.businessPack.create({
      data: {
        id: `test-candidate-orphan-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId: null,
        name: "Invalid orphan Candidate",
        enabled: true,
        revision: 1,
        lifecycle: "draft",
        configJson,
        contentHash: canonical.hashCanonical(configJson)
      }
    });
  }, "database must reject Candidate markers on a legacy BusinessPack row");

  await assertConstraintRejected(async tx => {
    const projectA = `test-project-case-a-${suffix}`;
    const projectB = `test-project-case-b-${suffix}`;
    await createProject(tx, projectA);
    await createProject(tx, projectB);
    const suite = await createSuite(tx, { id: `test-suite-case-a-${suffix}`, projectId: projectA });
    await createCase(tx, { id: `test-case-cross-project-${suffix}`, suiteId: suite.id, projectId: projectB });
  }, "database must reject a cross-Project ArenaCase/Suite binding");

  await assertConstraintRejected(async tx => {
    const projectA = `test-project-knowledge-a-${suffix}`;
    const projectB = `test-project-knowledge-b-${suffix}`;
    await createProject(tx, projectA);
    await createProject(tx, projectB);
    const candidate = await createCandidate(tx, { id: `test-candidate-knowledge-a-${suffix}`, projectId: projectA });
    await tx.knowledgeSource.create({
      data: {
        id: `test-knowledge-cross-project-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId: projectB,
        businessPackId: candidate.id,
        name: "synthetic.md",
        type: "md",
        storageRef: "synthetic.md",
        fileSizeBytes: 1,
        contentHash: canonical.hashCanonical("synthetic"),
        normalizedText: "synthetic"
      }
    });
  }, "database must reject a KnowledgeSource bound to another Project Candidate");

  await assertConstraintRejected(async tx => {
    const projectId = `test-project-run-${suffix}`;
    await createProject(tx, projectId);
    const candidate = await createCandidate(tx, { id: `test-candidate-run-${suffix}`, projectId });
    const suite = await createSuite(tx, { id: `test-suite-run-${suffix}`, projectId });
    await createRun(tx, { id: `test-run-revision-mismatch-${suffix}`, projectId, candidate, suite, revision: 2 });
  }, "database must reject an ArenaRun whose Candidate revision/hash is not exact");

  await assertConstraintRejected(async tx => {
    const projectId = `test-project-run-suite-${suffix}`;
    await createProject(tx, projectId);
    const candidate = await createCandidate(tx, { id: `test-candidate-run-suite-${suffix}`, projectId });
    const suite = await createSuite(tx, { id: `test-suite-run-hash-${suffix}`, projectId });
    await createRun(tx, {
      id: `test-run-suite-hash-mismatch-${suffix}`,
      projectId,
      candidate,
      suite,
      suiteHash: canonical.hashCanonical({ wrong: true })
    });
  }, "database must reject an ArenaRun whose Suite hash is not exact");

  await assertConstraintRejected(async tx => {
    const projectA = `test-project-result-a-${suffix}`;
    const projectB = `test-project-result-b-${suffix}`;
    await createProject(tx, projectA);
    await createProject(tx, projectB);
    const candidateA = await createCandidate(tx, { id: `test-candidate-result-a-${suffix}`, projectId: projectA });
    const suiteA = await createSuite(tx, { id: `test-suite-result-a-${suffix}`, projectId: projectA });
    const suiteB = await createSuite(tx, { id: `test-suite-result-b-${suffix}`, projectId: projectB });
    const runA = await createRun(tx, { id: `test-run-result-a-${suffix}`, projectId: projectA, candidate: candidateA, suite: suiteA });
    const caseB = await createCase(tx, { id: `test-case-result-b-${suffix}`, suiteId: suiteB.id, projectId: projectB });
    await tx.arenaResult.create({
      data: {
        id: `test-result-cross-project-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId: projectA,
        suiteId: suiteA.id,
        arenaRunId: runA.id,
        arenaCaseId: caseB.id,
        status: "PASS",
        generatedReply: "synthetic"
      }
    });
  }, "database must reject an ArenaResult joining a Run and Case from different Projects");

  await assertConstraintRejected(async tx => {
    const projectId = `test-project-result-suite-${suffix}`;
    await createProject(tx, projectId);
    const candidate = await createCandidate(tx, { id: `test-candidate-result-suite-${suffix}`, projectId });
    const suiteA = await createSuite(tx, { id: `test-suite-result-same-a-${suffix}`, projectId });
    const suiteB = await createSuite(tx, { id: `test-suite-result-same-b-${suffix}`, projectId, revision: 2 });
    const runA = await createRun(tx, { id: `test-run-result-same-a-${suffix}`, projectId, candidate, suite: suiteA });
    const caseB = await createCase(tx, { id: `test-case-result-same-b-${suffix}`, suiteId: suiteB.id, projectId });
    assert.equal(await tx.arenaRun.count({
      where: { id: runA.id, projectId, enterpriseId: "enterprise-local", suiteId: suiteA.id }
    }), 1, "Run/Suite A prerequisite must exist before the negative Result write");
    assert.equal(await tx.arenaCase.count({
      where: { id: caseB.id, projectId, enterpriseId: "enterprise-local", suiteId: suiteB.id }
    }), 1, "Case/Suite B prerequisite must exist before the negative Result write");
    assert.equal(await tx.arenaCase.count({
      where: { id: caseB.id, projectId, enterpriseId: "enterprise-local", suiteId: suiteA.id }
    }), 0, "Case B must not satisfy the Result's pinned Suite A tuple");
    await tx.arenaResult.create({
      data: {
        id: `test-result-cross-suite-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId,
        suiteId: suiteA.id,
        arenaRunId: runA.id,
        arenaCaseId: caseB.id,
        status: "PASS",
        generatedReply: "synthetic"
      }
    });
  }, "database must reject a same-Project Result whose Case belongs to another Suite", /P2003/);

  await assertConstraintRejected(async tx => {
    const projectId = `test-project-candidate-immutable-${suffix}`;
    await createProject(tx, projectId);
    const candidate = await createCandidate(tx, { id: `test-candidate-immutable-${suffix}`, projectId });
    const suite = await createSuite(tx, { id: `test-suite-candidate-immutable-${suffix}`, projectId });
    const run = await createRun(tx, { id: `test-run-candidate-immutable-${suffix}`, projectId, candidate, suite });
    await tx.businessPackRelease.create({
      data: {
        id: `test-release-candidate-immutable-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId,
        sourceBusinessPackId: candidate.id,
        sourceBusinessPackEnterpriseId: "enterprise-local",
        sourceBusinessPackHash: candidate.contentHash,
        arenaRunId: run.id,
        candidateBusinessPackId: candidate.id,
        candidateBusinessPackRevision: candidate.revision,
        candidateBusinessPackHash: candidate.contentHash,
        releaseNumber: 1,
        displayName: "Pinned immutable evidence",
        releaseKind: "arena",
        snapshotJson: { synthetic: true },
        snapshotHash: canonical.hashCanonical({ synthetic: true }),
        humanAcceptanceSnapshot: { decision: "PASS" },
        publishedBy: "test-admin"
      }
    });
    const replacementHash = canonical.hashCanonical({ changed: true });
    await tx.businessPack.update({
      where: { id: candidate.id },
      data: { revision: 2, contentHash: replacementHash }
    });
  }, "database must reject mutation of Candidate revision/hash pinned by Run and Release evidence");

  await assertConstraintRejected(async tx => {
    const projectId = `test-project-suite-immutable-${suffix}`;
    await createProject(tx, projectId);
    const candidate = await createCandidate(tx, { id: `test-candidate-suite-immutable-${suffix}`, projectId });
    const suite = await createSuite(tx, { id: `test-suite-immutable-${suffix}`, projectId });
    await createRun(tx, { id: `test-run-suite-immutable-${suffix}`, projectId, candidate, suite });
    await tx.arenaSuite.update({
      where: { id: suite.id },
      data: { contentHash: canonical.hashCanonical({ changed: true }) }
    });
  }, "database must reject mutation of a Suite hash pinned by an ArenaRun");

  await assertConstraintRejected(async tx => {
    const projectA = `test-project-release-a-${suffix}`;
    const projectB = `test-project-release-b-${suffix}`;
    await createProject(tx, projectA);
    await createProject(tx, projectB);
    const candidateB = await createCandidate(tx, { id: `test-candidate-release-b-${suffix}`, projectId: projectB });
    const suiteB = await createSuite(tx, { id: `test-suite-release-b-${suffix}`, projectId: projectB });
    const runB = await createRun(tx, { id: `test-run-release-b-${suffix}`, projectId: projectB, candidate: candidateB, suite: suiteB });
    await tx.businessPackRelease.create({
      data: {
        id: `test-release-cross-project-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId: projectA,
        sourceBusinessPackId: candidateB.id,
        sourceBusinessPackEnterpriseId: "enterprise-local",
        sourceBusinessPackHash: candidateB.contentHash,
        arenaRunId: runB.id,
        candidateBusinessPackId: candidateB.id,
        candidateBusinessPackRevision: candidateB.revision,
        candidateBusinessPackHash: candidateB.contentHash,
        releaseNumber: 1,
        displayName: "Invalid cross-Project Release",
        releaseKind: "arena",
        snapshotJson: { synthetic: true },
        snapshotHash: canonical.hashCanonical({ synthetic: true }),
        humanAcceptanceSnapshot: { decision: "PASS" },
        publishedBy: "test-admin"
      }
    });
  }, "database must reject a Release whose ArenaRun belongs to another Project");

  await assertConstraintRejected(async tx => {
    const projectA = `test-project-active-a-${suffix}`;
    const projectB = `test-project-active-b-${suffix}`;
    await createProject(tx, projectA);
    const importedB = await repository.importV1CompatibilityReleaseWithinTransaction(tx, {
      enterpriseId: "enterprise-local",
      sourceBusinessPackId: "bp-sales-sample",
      projectId: projectB,
      projectKey: projectB,
      projectName: projectB,
      actor: "test-admin",
      reason: "cross-Project pointer rejection",
      activate: false
    });
    await tx.project.update({ where: { id: projectA }, data: { activeReleaseId: importedB.release.id, arenaEnabled: true } });
  }, "database must reject an active Release pointer into another Project");

  await assertConstraintRejected(async tx => {
    const otherEnterpriseId = `test-enterprise-release-${suffix}`;
    const otherPackId = `test-legacy-pack-release-${suffix}`;
    const projectId = `test-project-release-enterprise-${suffix}`;
    await tx.enterprise.create({ data: { id: otherEnterpriseId, name: otherEnterpriseId } });
    await tx.businessPack.create({ data: { id: otherPackId, enterpriseId: otherEnterpriseId, name: otherPackId, enabled: true } });
    await createProject(tx, projectId);
    await tx.businessPackRelease.create({
      data: {
        id: `test-release-enterprise-mismatch-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId,
        sourceBusinessPackId: otherPackId,
        sourceBusinessPackEnterpriseId: otherEnterpriseId,
        sourceBusinessPackHash: canonical.hashCanonical({ source: otherPackId }),
        releaseNumber: 0,
        displayName: "Invalid source enterprise",
        releaseKind: "v1_compatibility",
        snapshotJson: { synthetic: true },
        snapshotHash: canonical.hashCanonical({ synthetic: true }),
        humanAcceptanceSnapshot: { decision: "PASS" },
        publishedBy: "test-admin"
      }
    });
  }, "database must reject a Release source from another enterprise");
}

async function assertTransactionalContracts(suffix) {
  const marker = new Error("ROLLBACK_SEQUENCE1_ACCEPTANCE");
  const projectAId = `test-project-arena-a-${suffix}`;
  const projectAKey = `test-project-arena-a-${suffix}`;
  try {
    await prisma.$transaction(async tx => {
      const imported = await repository.importV1CompatibilityReleaseWithinTransaction(tx, {
        enterpriseId: "enterprise-local",
        sourceBusinessPackId: "bp-sales-sample",
        projectId: projectAId,
        projectKey: projectAKey,
        projectName: "Sequence 1 Project A",
        actor: "test-admin",
        reason: "Sequence 1 compatibility acceptance",
        activate: false
      });
      assert.equal(imported.created, true);
      assert.equal(imported.release.releaseNumber, 0);
      assert.equal(imported.release.releaseKind, "v1_compatibility");
      assert.equal(imported.project.activeReleaseId, null);
      assert.equal(imported.project.arenaEnabled, false);
      assert.equal(imported.project.releasePointerRevision, 0);
      assert.equal(imported.release.snapshotHash, imported.sourceBusinessPackHash);
      const snapshotText = JSON.stringify(imported.release.snapshotJson);
      for (const realCustomerMarker of ["sales-lead-001", "sales-lead-002", "lead-001", "lead-002", "苏州衡准医疗器械检测中心"]) {
        assert.equal(snapshotText.includes(realCustomerMarker), false, `compatibility snapshot leaked Customer data: ${realCustomerMarker}`);
      }
      const events = imported.project.releaseEventsJson;
      assert.ok(Array.isArray(events));
      assert.deepEqual(Object.keys(events[0]).sort(), ["action", "actor", "reason", "sourceRelease", "targetRelease", "timestamp"]);

      const idempotent = await repository.importV1CompatibilityReleaseWithinTransaction(tx, {
        enterpriseId: "enterprise-local",
        sourceBusinessPackId: "bp-sales-sample",
        projectId: projectAId,
        projectKey: projectAKey,
        projectName: "Sequence 1 Project A",
        actor: "test-admin",
        reason: "Sequence 1 compatibility acceptance",
        activate: true
      });
      assert.equal(idempotent.created, false);
      assert.equal(idempotent.release.id, imported.release.id);
      assert.equal(idempotent.project.activeReleaseId, imported.release.id);
      assert.equal(idempotent.project.arenaEnabled, true);
      assert.equal(idempotent.project.releasePointerRevision, 1);
      const repeatedActivation = await repository.importV1CompatibilityReleaseWithinTransaction(tx, {
        enterpriseId: "enterprise-local",
        sourceBusinessPackId: "bp-sales-sample",
        projectId: projectAId,
        projectKey: projectAKey,
        projectName: "Sequence 1 Project A",
        actor: "test-admin",
        reason: "Sequence 1 idempotent activation acceptance",
        activate: true
      });
      assert.equal(repeatedActivation.project.releasePointerRevision, 1, "idempotent activation must not move the pointer revision");

      const legacy = await repository.resolveProductionBrain(tx, {
        enterpriseId: "enterprise-local",
        businessPackId: "bp-sales-sample",
        projectArenaFeatureEnabled: false
      });
      assert.equal(legacy.mode, "legacy_v1");

      const active = await repository.resolveProductionBrain(tx, {
        enterpriseId: "enterprise-local",
        businessPackId: "bp-sales-sample",
        projectKey: projectAKey,
        projectArenaFeatureEnabled: true
      });
      assert.equal(active.mode, "active_release");
      assert.equal(active.releaseId, imported.release.id);

      const tamperedSnapshot = structuredClone(imported.release.snapshotJson);
      tamperedSnapshot.productionBinding.businessPackId = "bp-cnas-sample";
      await tx.businessPackRelease.update({ where: { id: imported.release.id }, data: { snapshotJson: tamperedSnapshot } });
      await assert.rejects(
        () => repository.resolveProductionBrain(tx, {
          enterpriseId: "enterprise-local",
          businessPackId: "bp-sales-sample",
          projectKey: projectAKey,
          projectArenaFeatureEnabled: true
        }),
        error => error?.code === "ACTIVE_RELEASE_HASH_MISMATCH",
        "tampered production binding must invalidate the Release hash"
      );
      await tx.businessPackRelease.update({
        where: { id: imported.release.id },
        data: { snapshotJson: imported.release.snapshotJson }
      });

      const retargetedSnapshot = structuredClone(imported.release.snapshotJson);
      retargetedSnapshot.productionBinding.businessPackId = "bp-cnas-sample";
      const retargetedHash = canonical.hashBusinessBrainSnapshot(retargetedSnapshot);
      await tx.businessPackRelease.update({
        where: { id: imported.release.id },
        data: { snapshotJson: retargetedSnapshot, snapshotHash: retargetedHash }
      });
      await assert.rejects(
        () => repository.resolveProductionBrain(tx, {
          enterpriseId: "enterprise-local",
          businessPackId: "bp-sales-sample",
          projectKey: projectAKey,
          projectArenaFeatureEnabled: true
        }),
        error => error?.code === "ACTIVE_RELEASE_BUSINESS_PACK_MISMATCH",
        "a re-hashed Release still cannot retarget another production BusinessPack"
      );
      await tx.businessPackRelease.update({
        where: { id: imported.release.id },
        data: { snapshotJson: imported.release.snapshotJson, snapshotHash: imported.release.snapshotHash }
      });

      const malformedSnapshot = structuredClone(imported.release.snapshotJson);
      malformedSnapshot.behavior = "not-a-business-brain";
      const malformedHash = canonical.hashBusinessBrainSnapshot(malformedSnapshot);
      await tx.businessPackRelease.update({
        where: { id: imported.release.id },
        data: { snapshotJson: malformedSnapshot, snapshotHash: malformedHash }
      });
      await assert.rejects(
        () => repository.resolveProductionBrain(tx, {
          enterpriseId: "enterprise-local",
          businessPackId: "bp-sales-sample",
          projectKey: projectAKey,
          projectArenaFeatureEnabled: true
        }),
        error => error?.code === "INVALID_RELEASE_SNAPSHOT",
        "self-consistent but structurally invalid Release snapshot must fail closed"
      );
      await tx.businessPackRelease.update({
        where: { id: imported.release.id },
        data: { snapshotJson: imported.release.snapshotJson, snapshotHash: imported.release.snapshotHash }
      });

      const candidate = await repository.createProjectCandidate(tx, {
        id: `test-candidate-a-${suffix}`,
        enterpriseId: "enterprise-local",
        projectId: projectAId,
        revision: 1,
        name: "Candidate revision 1",
        config: { synthetic: true, rules: { urgency: "confirm-before-promising" } }
      });
      assert.equal(candidate.enabled, false);
      assert.equal(candidate.lifecycle, "draft");
      const enabledV1Ids = (await tx.businessPack.findMany({ where: { enterpriseId: "enterprise-local", enabled: true }, select: { id: true } })).map(item => item.id);
      assert.equal(enabledV1Ids.includes(candidate.id), false, "Candidate must not enter the existing V1 enabled set");
      const stillActive = await repository.resolveProductionBrain(tx, {
        enterpriseId: "enterprise-local",
        businessPackId: "bp-sales-sample",
        projectKey: projectAKey,
        projectArenaFeatureEnabled: true
      });
      assert.equal(stillActive.releaseId, imported.release.id, "production resolver must ignore Candidate rows");

      const suite = await createSuite(tx, { id: `test-suite-activation-conflict-${suffix}`, projectId: projectAId });
      const run = await createRun(tx, {
        id: `test-run-activation-conflict-${suffix}`,
        projectId: projectAId,
        candidate,
        suite
      });
      const arenaRelease = await tx.businessPackRelease.create({
        data: {
          id: `test-release-activation-conflict-${suffix}`,
          enterpriseId: "enterprise-local",
          projectId: projectAId,
          sourceBusinessPackId: candidate.id,
          sourceBusinessPackEnterpriseId: "enterprise-local",
          sourceBusinessPackHash: candidate.contentHash,
          arenaRunId: run.id,
          candidateBusinessPackId: candidate.id,
          candidateBusinessPackRevision: candidate.revision,
          candidateBusinessPackHash: candidate.contentHash,
          releaseNumber: 1,
          displayName: "Arena Release R1",
          releaseKind: "arena",
          snapshotJson: imported.release.snapshotJson,
          snapshotHash: imported.release.snapshotHash,
          humanAcceptanceSnapshot: { decision: "PASS" },
          publishedBy: "test-admin"
        }
      });
      await tx.project.update({
        where: { id: projectAId },
        data: { activeReleaseId: arenaRelease.id, releasePointerRevision: { increment: 1 } }
      });
      await assert.rejects(
        () => repository.importV1CompatibilityReleaseWithinTransaction(tx, {
          enterpriseId: "enterprise-local",
          sourceBusinessPackId: "bp-sales-sample",
          projectId: projectAId,
          projectKey: projectAKey,
          projectName: "Sequence 1 Project A",
          actor: "test-admin",
          reason: "must not replace an existing active Release",
          activate: true
        }),
        /cannot replace another active Release/,
        "compatibility activation must not overwrite another active Release"
      );
      await assert.rejects(
        () => repository.resolveProductionBrain(tx, {
          enterpriseId: "enterprise-other",
          businessPackId: "bp-sales-sample",
          projectKey: projectAKey,
          projectArenaFeatureEnabled: true
        }),
        error => error?.code === "PROJECT_OUT_OF_SCOPE"
      );

      const sourcePack = await tx.businessPack.findUniqueOrThrow({ where: { id: "bp-sales-sample" } });
      assert.equal(sourcePack.projectId, null);
      assert.equal(sourcePack.revision, null);
      assert.equal(sourcePack.lifecycle, null);
      assert.equal(sourcePack.configJson, null);
      assert.equal(sourcePack.contentHash, null);
      throw marker;
    });
    assert.fail("Sequence 1 acceptance transaction must roll back");
  } catch (error) {
    if (error !== marker) throw error;
  }
}

async function main() {
  assertLocalDatabaseTarget();
  assertStaticContract();
  for (const [index, migrationName] of migrationNames.entries()) {
    const migrationRows = await prisma.$queryRawUnsafe(
      'SELECT migration_name, checksum, finished_at, rolled_back_at FROM "_prisma_migrations" WHERE migration_name = $1',
      migrationName
    );
    assert.equal(migrationRows.length, 1, `${migrationName} must be applied exactly once`);
    const fileChecksum = crypto.createHash("sha256").update(fs.readFileSync(migrationPaths[index])).digest("hex");
    assert.equal(migrationRows[0].checksum, fileChecksum, `${migrationName} checksum must match the applied migration`);
    assert.ok(migrationRows[0].finished_at);
    assert.equal(migrationRows[0].rolled_back_at, null);
  }

  const legacyPacks = await prisma.businessPack.findMany({
    where: { id: { in: ["bp-sales-sample", "bp-cnas-sample"] } },
    orderBy: { id: "asc" }
  });
  assert.deepEqual(legacyPacks.map(item => item.id), ["bp-cnas-sample", "bp-sales-sample"]);
  for (const pack of legacyPacks) {
    assert.equal(pack.projectId, null);
    assert.equal(pack.revision, null);
    assert.equal(pack.lifecycle, null);
    assert.equal(pack.configJson, null);
    assert.equal(pack.contentHash, null);
    assert.equal(pack.enabled, true);
  }

  const before = await historicalBusinessFingerprint();
  const suffix = `${process.pid}-${Date.now()}`;
  await assertDatabaseConstraints(suffix);
  await assertTransactionalContracts(suffix);
  const after = await historicalBusinessFingerprint();
  assert.equal(after, before, "Sequence 1 acceptance must not modify historical V1 business data");
  const residueCounts = await Promise.all([
    prisma.project.count({ where: { id: { startsWith: "test-project-" } } }),
    prisma.businessPack.count({ where: { id: { startsWith: "test-candidate-" } } }),
    prisma.knowledgeSource.count({ where: { id: { startsWith: "test-knowledge-" } } }),
    prisma.arenaSuite.count({ where: { id: { startsWith: "test-suite-" } } }),
    prisma.arenaCase.count({ where: { id: { startsWith: "test-case-" } } }),
    prisma.arenaRun.count({ where: { id: { startsWith: "test-run-" } } }),
    prisma.arenaResult.count({ where: { id: { startsWith: "test-result-" } } }),
    prisma.businessPackRelease.count({ where: { id: { startsWith: "test-release-" } } })
  ]);
  assert.deepEqual(residueCounts, Array(residueCounts.length).fill(0));

  console.log(JSON.stringify({
    status: "PASS",
    migrationApplied: true,
    schemaCompatibility: true,
    legacyBusinessPacksUnmodified: legacyPacks.map(item => item.id),
    v1CompatibilityRelease: true,
    projectIsolation: true,
    candidateProductionIsolation: true,
    syntheticArenaBoundary: true,
    historicalBusinessDataModified: false,
    testResidue: 0
  }));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
