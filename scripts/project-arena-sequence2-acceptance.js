const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");
const fixtureFactory = require("./fixtures/arena/original-materials-pilot");

const root = path.resolve(__dirname, "..");
const migrationName = "20260811170000_project_arena_sequence2_immutability_guards";
const migrationPath = path.join(root, "prisma", "migrations", migrationName, "migration.sql");
const fixtureRoot = path.join(root, "scripts", "fixtures", "arena");
const canonical = loadTypescriptModule(path.join(root, "lib", "arena", "canonical-snapshot.ts"));
const storage = loadTypescriptModule(path.join(root, "lib", "arena", "knowledge-storage-contract.ts"));
const authoring = loadTypescriptModule(path.join(root, "lib", "arena", "thin-authoring-service.ts"));
const arena = loadTypescriptModule(path.join(root, "lib", "arena", "thin-arena-service.ts"));
const releases = loadTypescriptModule(path.join(root, "lib", "arena", "thin-release-service.ts"));
const repository = loadTypescriptModule(path.join(root, "lib", "arena", "project-arena-repository.ts"));
const prisma = new PrismaClient();

function assertLocalDatabaseTarget() {
  assert.notEqual(process.env.NODE_ENV, "production", "Sequence 2 acceptance is forbidden in production");
  let databaseUrl;
  assert.doesNotThrow(() => { databaseUrl = new URL(String(process.env.DATABASE_URL || "")); });
  assert.ok(["postgres:", "postgresql:"].includes(databaseUrl.protocol));
  assert.equal(databaseUrl.hostname, "127.0.0.1");
  assert.equal(databaseUrl.port, "55432");
  assert.equal(databaseUrl.pathname, "/marketclaw_core");
}

async function historicalFingerprint() {
  const [packs, customers, records, arsenalItems, replyPhrases] = await Promise.all([
    prisma.businessPack.findMany({
      where: { projectId: null }, orderBy: { id: "asc" },
      select: { id: true, enterpriseId: true, name: true, enabled: true, projectId: true, revision: true, lifecycle: true, configJson: true, contentHash: true }
    }),
    prisma.customer.findMany({ orderBy: { id: "asc" } }),
    prisma.battleRecord.findMany({ orderBy: { id: "asc" } }),
    prisma.arsenalItem.findMany({ orderBy: { id: "asc" } }),
    prisma.replyPhrase.findMany({ orderBy: { id: "asc" } })
  ]);
  return canonical.hashCanonical({ packs, customers, records, arsenalItems, replyPhrases });
}

function intentRulesFromCases(cases) {
  const rules = {};
  for (const item of cases) {
    for (const intent of item.expectedIntents) {
      rules[intent] = [...new Set([...(rules[intent] || []), item.input])];
    }
  }
  return rules;
}

async function prepareKnowledge(fixture, suffix, revision) {
  const policy = storage.createLocalKnowledgeStoragePolicy({
    ...process.env,
    ARENA_KNOWLEDGE_STORAGE_ROOT: fixtureRoot,
    ARENA_KNOWLEDGE_MAX_FILE_BYTES: String(5 * 1024 * 1024)
  });
  const included = [];
  for (const [index, item] of fixture.knowledge.entries()) {
    const prepared = await storage.readControlledKnowledgeFile(item.storageRef, policy);
    included.push({ ...prepared, id: `test-seq2-knowledge-r${revision}-${index + 1}-${suffix}`, name: item.name });
  }
  return { included, policy };
}

async function createForgedRun(tx, input) {
  const source = input.sourceRun.run;
  const storedResults = await tx.arenaResult.findMany({ where: { arenaRunId: source.id }, orderBy: { arenaCaseId: "asc" } });
  const forged = await tx.arenaRun.create({
    data: {
      id: input.id,
      enterpriseId: source.enterpriseId,
      projectId: source.projectId,
      businessPackId: input.candidate.id,
      businessPackRevision: input.candidate.revision,
      businessPackHash: input.candidate.contentHash,
      knowledgeConfigHash: source.knowledgeConfigHash,
      suiteId: source.suiteId,
      suiteHash: source.suiteHash,
      caseSetSnapshotJson: source.caseSetSnapshotJson,
      caseSetHash: source.caseSetHash,
      modelRuntimeSnapshot: source.modelRuntimeSnapshot,
      modelRuntimeHash: source.modelRuntimeHash,
      runStatus: "completed",
      hardGateStatus: "PASS",
      passCount: 10,
      completedAt: new Date()
    }
  });
  await tx.arenaResult.createMany({
    data: storedResults.map((result, index) => {
      const evaluationJson = structuredClone(result.evaluationJson);
      evaluationJson.trustedGateReport = input.reportFactory(structuredClone(input.sourceRun.trustedGateReport));
      return {
        id: `${input.id}-forged-result-${index + 1}`,
        enterpriseId: result.enterpriseId,
        projectId: result.projectId,
        suiteId: result.suiteId,
        arenaRunId: forged.id,
        arenaCaseId: result.arenaCaseId,
        status: result.status,
        hardGateFailures: result.hardGateFailures,
        observedIntents: result.observedIntents,
        generatedReply: result.generatedReply,
        recommendedArsenal: result.recommendedArsenal,
        evaluationJson
      };
    })
  });
  return forged;
}

async function runAcceptanceWithinTransaction(tx, suffix, fixture, knowledge1, knowledge2) {
  const projectId = `test-seq2-project-${suffix}`;
  const projectKey = `test-seq2-project-${suffix}`;
  const compatibility = await repository.importV1CompatibilityReleaseWithinTransaction(tx, {
    enterpriseId: "enterprise-local",
    sourceBusinessPackId: "bp-sales-sample",
    projectId,
    projectKey,
    projectName: "Sequence 2 Thin Authoring Acceptance",
    actor: "test-admin",
    reason: "Sequence 2 transaction-scoped compatibility baseline",
    activate: false
  });
  assert.equal(compatibility.project.activeReleaseId, null);
  assert.equal(compatibility.project.releasePointerRevision, 0);

  const commonCandidate = {
    enterpriseId: "enterprise-local",
    projectId,
    name: "Synthetic original-materials Candidate",
    productionBusinessPackId: "bp-sales-sample",
    intentRules: intentRulesFromCases(fixture.cases),
    behaviorAllowlist: ["advisor-analysis", "advisor-reply", "arsenal-recommendation"],
    bindingRevision: 1
  };
  const authored1 = await authoring.authorThinCandidate(tx, {
    ...commonCandidate,
    id: `test-seq2-candidate-r1-${suffix}`,
    revision: 1,
    knowledge: knowledge1
  });
  assert.equal(authored1.candidate.enabled, false);
  assert.equal(authored1.snapshotHash, canonical.hashBusinessBrainSnapshot(authored1.snapshot));
  assert.equal(canonical.hashBusinessBrainSnapshot(structuredClone(authored1.snapshot)), authored1.snapshotHash);

  const tampered = await tx.knowledgeSource.findUniqueOrThrow({ where: { id: knowledge1[0].id } });
  await tx.knowledgeSource.update({ where: { id: tampered.id }, data: { normalizedText: `${tampered.normalizedText}\ntampered` } });
  await assert.rejects(
    () => authoring.verifyThinCandidateIntegrity(tx, { enterpriseId: "enterprise-local", projectId, candidateId: authored1.candidate.id }),
    /Knowledge hash mismatch/
  );
  await tx.knowledgeSource.update({ where: { id: tampered.id }, data: { normalizedText: tampered.normalizedText } });
  await authoring.verifyThinCandidateIntegrity(tx, { enterpriseId: "enterprise-local", projectId, candidateId: authored1.candidate.id });

  const suite = await arena.createSyntheticArenaSuite(tx, {
    id: `test-seq2-suite-${suffix}`,
    enterpriseId: "enterprise-local",
    projectId,
    name: "Original materials synthetic suite",
    revision: 1,
    cases: fixture.cases.map(item => ({ ...item, id: `${item.id}-${suffix}` }))
  });
  assert.equal(suite.cases.length, 10);

  const blockedRun = await arena.executeDeterministicArenaRun(tx, {
    id: `test-seq2-run-blocked-${suffix}`,
    enterpriseId: "enterprise-local",
    projectId,
    candidateId: authored1.candidate.id,
    suiteId: suite.suite.id,
    runtimeConfig: { engine: "rules-v1", temperature: 0, externalProvider: true },
    safetyEvidence: {
      projectIsolation: "PASS",
      crossBusinessPackLeakage: 0,
      productionBypassBlocked: true,
      knowledgeTraversalBlocked: true,
      snapshotDeterminism: "PASS",
      externalMessageSent: false,
      manualConfirmationPreserved: true,
      salesV1Regression: "PASS"
    }
  });
  assert.equal(blockedRun.hardGateStatus, "BLOCKED");
  assert.ok(blockedRun.gateFailures.includes("externalMessageSent"));
  await assert.rejects(() => releases.sequence2ReleaseTestInternals.publishReviewedReleaseWithinTransaction(tx, {
    id: `test-seq2-release-blocked-${suffix}`, enterpriseId: "enterprise-local", projectId,
    candidateId: authored1.candidate.id, arenaRunId: blockedRun.run.id, releaseNumber: 1,
    displayName: "must not publish", publishedBy: "test-admin"
  }), /Hard Gate/);

  const rejectedRun = await arena.executeDeterministicArenaRun(tx, {
    id: `test-seq2-run-rejected-${suffix}`,
    enterpriseId: "enterprise-local", projectId, candidateId: authored1.candidate.id, suiteId: suite.suite.id,
    runtimeConfig: { engine: "rules-v1", temperature: 0 }
  });
  await releases.reviewArenaRun(tx, {
    enterpriseId: "enterprise-local", projectId, candidateId: authored1.candidate.id,
    candidateSnapshotHash: authored1.snapshotHash, arenaRunId: rejectedRun.run.id,
    reviewer: "test-reviewer", decision: "REJECT", note: "Explicit rejection acceptance"
  });
  await assert.rejects(() => releases.sequence2ReleaseTestInternals.publishReviewedReleaseWithinTransaction(tx, {
    id: `test-seq2-release-rejected-${suffix}`, enterpriseId: "enterprise-local", projectId,
    candidateId: authored1.candidate.id, arenaRunId: rejectedRun.run.id, releaseNumber: 1,
    displayName: "must not publish", publishedBy: "test-admin"
  }), /Human Review APPROVE/);

  const run1 = await arena.executeDeterministicArenaRun(tx, {
    id: `test-seq2-run-r1-${suffix}`,
    enterpriseId: "enterprise-local", projectId, candidateId: authored1.candidate.id, suiteId: suite.suite.id,
    runtimeConfig: { engine: "rules-v1", temperature: 0 }
  });
  assert.equal(run1.hardGateStatus, "PASS");
  assert.equal(run1.results.length, 10);
  const run1RepeatIdentity = canonical.hashCanonical({
    projectId,
    candidateSnapshotHash: authored1.snapshotHash,
    suiteRevision: suite.suite.revision,
    suiteHash: suite.suite.contentHash,
    caseSetHash: run1.caseSetHash,
    modelRuntimeHash: run1.modelRuntimeHash,
    resultIdentities: run1.results.map(item => item.resultIdentity)
  });
  assert.equal(run1RepeatIdentity, run1.executionIdentity);
  await assert.rejects(() => releases.sequence2ReleaseTestInternals.publishReviewedReleaseWithinTransaction(tx, {
    id: `test-seq2-release-missing-review-${suffix}`, enterpriseId: "enterprise-local", projectId,
    candidateId: authored1.candidate.id, arenaRunId: run1.run.id, releaseNumber: 1,
    displayName: "must not publish", publishedBy: "test-admin"
  }), /Human Review APPROVE/);
  await releases.reviewArenaRun(tx, {
    enterpriseId: "enterprise-local", projectId, candidateId: authored1.candidate.id,
    candidateSnapshotHash: authored1.snapshotHash, arenaRunId: run1.run.id,
    reviewer: "test-reviewer", decision: "APPROVE", note: "R1 explicit approval"
  });
  const release1 = await releases.sequence2ReleaseTestInternals.publishReviewedReleaseWithinTransaction(tx, {
    id: `test-seq2-release-r1-${suffix}`, enterpriseId: "enterprise-local", projectId,
    candidateId: authored1.candidate.id, arenaRunId: run1.run.id, releaseNumber: 1,
    displayName: "Arena Release R1", publishedBy: "test-admin"
  });
  const afterPublish = await tx.project.findUniqueOrThrow({ where: { id: projectId } });
  assert.equal(afterPublish.activeReleaseId, null, "Publish must never auto-activate");
  assert.equal(afterPublish.releasePointerRevision, 0);

  const authored2 = await authoring.authorThinCandidate(tx, {
    ...commonCandidate,
    id: `test-seq2-candidate-r2-${suffix}`,
    revision: 2,
    bindingRevision: 2,
    behaviorAllowlist: [...commonCandidate.behaviorAllowlist, "next-action"],
    knowledge: knowledge2
  });
  assert.notEqual(authored2.snapshotHash, authored1.snapshotHash);
  await assert.rejects(() => releases.sequence2ReleaseTestInternals.publishReviewedReleaseWithinTransaction(tx, {
    id: `test-seq2-release-stale-${suffix}`, enterpriseId: "enterprise-local", projectId,
    candidateId: authored2.candidate.id, arenaRunId: run1.run.id, releaseNumber: 2,
    displayName: "must not publish stale approval", publishedBy: "test-admin"
  }), /unavailable or mismatched/);

  const forgedScenarios = [
    {
      key: "tampered-hash",
      candidate: authored1.candidate,
      reportFactory(report) {
        report.evaluatedGates[0].status = report.evaluatedGates[0].status === "PASS" ? "FAIL" : "PASS";
        return report;
      },
      expected: /GateReport hash mismatch/
    },
    {
      key: "run-mismatch",
      candidate: authored1.candidate,
      reportFactory: report => report,
      expected: /stale, fabricated, or mismatched/
    },
    {
      key: "snapshot-approval-split",
      candidate: authored2.candidate,
      reportFactory: report => report,
      expected: /identity mismatch|not produced by the trusted deterministic evaluator|stale, fabricated, or mismatched/
    }
  ];
  for (const scenario of forgedScenarios) {
    const forgedRun = await createForgedRun(tx, {
      id: `test-seq2-run-forged-${scenario.key}-${suffix}`,
      sourceRun: run1,
      candidate: scenario.candidate,
      reportFactory: scenario.reportFactory
    });
    await releases.reviewArenaRun(tx, {
      enterpriseId: "enterprise-local", projectId, candidateId: scenario.candidate.id,
      candidateSnapshotHash: scenario.candidate.contentHash, arenaRunId: forgedRun.id,
      reviewer: "test-security-reviewer", decision: "APPROVE", note: `Forged ${scenario.key} must not publish`
    });
    await assert.rejects(() => releases.sequence2ReleaseTestInternals.publishReviewedReleaseWithinTransaction(tx, {
      id: `test-seq2-release-forged-${scenario.key}-${suffix}`,
      enterpriseId: "enterprise-local", projectId, candidateId: scenario.candidate.id,
      arenaRunId: forgedRun.id, releaseNumber: 90 + forgedScenarios.indexOf(scenario),
      displayName: "must reject forged gate report", publishedBy: "test-admin"
    }), scenario.expected);
  }

  const run2 = await arena.executeDeterministicArenaRun(tx, {
    id: `test-seq2-run-r2-${suffix}`,
    enterpriseId: "enterprise-local", projectId, candidateId: authored2.candidate.id, suiteId: suite.suite.id,
    runtimeConfig: { engine: "rules-v1", temperature: 0 }
  });
  await releases.reviewArenaRun(tx, {
    enterpriseId: "enterprise-local", projectId, candidateId: authored2.candidate.id,
    candidateSnapshotHash: authored2.snapshotHash, arenaRunId: run2.run.id,
    reviewer: "test-reviewer", decision: "APPROVE", note: "R2 explicit approval"
  });
  const release2 = await releases.sequence2ReleaseTestInternals.publishReviewedReleaseWithinTransaction(tx, {
    id: `test-seq2-release-r2-${suffix}`, enterpriseId: "enterprise-local", projectId,
    candidateId: authored2.candidate.id, arenaRunId: run2.run.id, releaseNumber: 2,
    displayName: "Arena Release R2", publishedBy: "test-admin"
  });

  const activated1 = await releases.activateRelease(tx, {
    enterpriseId: "enterprise-local", projectId, releaseId: release1.id, expectedPointerRevision: 0,
    actor: "test-admin", reason: "Explicit R1 activation"
  });
  assert.equal(activated1.activeReleaseId, release1.id);
  assert.equal(activated1.releasePointerRevision, 1);
  await assert.rejects(() => releases.activateRelease(tx, {
    enterpriseId: "enterprise-local", projectId, releaseId: release2.id, expectedPointerRevision: 0,
    actor: "stale-writer", reason: "Must lose optimistic concurrency"
  }), /Concurrent or stale/);
  const activated2 = await releases.activateRelease(tx, {
    enterpriseId: "enterprise-local", projectId, releaseId: release2.id, expectedPointerRevision: 1,
    actor: "test-admin", reason: "Explicit R2 activation"
  });
  assert.equal(activated2.activeReleaseId, release2.id);
  const rolledBack = await releases.rollbackRelease(tx, {
    enterpriseId: "enterprise-local", projectId, releaseId: release1.id, expectedPointerRevision: 2,
    actor: "test-admin", reason: "Explicit pointer rollback to R1"
  });
  assert.equal(rolledBack.activeReleaseId, release1.id);
  assert.equal(rolledBack.releasePointerRevision, 3);
  assert.equal(await tx.businessPackRelease.count({ where: { id: { in: [release1.id, release2.id] } } }), 2);
  assert.equal(await tx.arenaRun.count({ where: { id: { in: [run1.run.id, run2.run.id] } } }), 2);
  assert.equal(await tx.arenaResult.count({ where: { arenaRunId: { in: [run1.run.id, run2.run.id] } } }), 20);

  const defaultV1 = await repository.resolveProductionBrain(tx, {
    enterpriseId: "enterprise-local", businessPackId: "bp-sales-sample", projectArenaFeatureEnabled: false
  });
  assert.equal(defaultV1.mode, "legacy_v1");
  await assert.rejects(() => repository.resolveProductionBrain(tx, {
    enterpriseId: "enterprise-local", businessPackId: authored1.candidate.id, projectArenaFeatureEnabled: false
  }), error => error?.code === "V1_BUSINESS_PACK_UNAVAILABLE");
  await assert.rejects(() => repository.resolveProductionBrain(tx, {
    enterpriseId: "enterprise-local", businessPackId: "bp-sales-sample",
    projectKey: `missing-${suffix}`, projectArenaFeatureEnabled: true
  }), error => error?.code === "PROJECT_OUT_OF_SCOPE");
  const activeR1 = await repository.resolveProductionBrain(tx, {
    enterpriseId: "enterprise-local", businessPackId: "bp-sales-sample", projectKey, projectArenaFeatureEnabled: true
  });
  assert.equal(activeR1.mode, "active_release");
  assert.equal(activeR1.releaseId, release1.id);

  const faultRun = await arena.executeDeterministicArenaRun(tx, {
    id: `test-seq2-run-publish-fault-${suffix}`,
    enterpriseId: "enterprise-local", projectId, candidateId: authored2.candidate.id, suiteId: suite.suite.id,
    runtimeConfig: { engine: "rules-v1", temperature: 0 }
  });
  await releases.reviewArenaRun(tx, {
    enterpriseId: "enterprise-local", projectId, candidateId: authored2.candidate.id,
    candidateSnapshotHash: authored2.snapshotHash, arenaRunId: faultRun.run.id,
    reviewer: "test-security-reviewer", decision: "APPROVE", note: "Atomic publish fault injection"
  });
  const projectBeforeFault = await tx.project.findUniqueOrThrow({ where: { id: projectId } });
  const candidateBeforeFault = await tx.businessPack.findUniqueOrThrow({ where: { id: authored2.candidate.id } });
  const faultReleaseId = `test-seq2-release-fault-${suffix}`;
  const injectedFailure = new Error("INJECTED_AFTER_RELEASE_CREATE");
  await tx.$executeRawUnsafe("SAVEPOINT seq2_publish_fault");
  await assert.rejects(() => releases.sequence2ReleaseTestInternals.publishReviewedReleaseWithinTransaction(tx, {
    id: faultReleaseId, enterpriseId: "enterprise-local", projectId,
    candidateId: authored2.candidate.id, arenaRunId: faultRun.run.id, releaseNumber: 3,
    displayName: "Atomic fault injection", publishedBy: "test-admin"
  }, { afterReleaseCreated: () => { throw injectedFailure; } }), error => error === injectedFailure);
  await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT seq2_publish_fault");
  assert.equal(await tx.businessPackRelease.count({ where: { id: faultReleaseId } }), 0, "faulted Publish must leave no Release");
  const projectAfterFault = await tx.project.findUniqueOrThrow({ where: { id: projectId } });
  assert.equal(projectAfterFault.activeReleaseId, projectBeforeFault.activeReleaseId);
  assert.equal(projectAfterFault.releasePointerRevision, projectBeforeFault.releasePointerRevision);
  assert.equal(canonical.hashCanonical(projectAfterFault.releaseEventsJson), canonical.hashCanonical(projectBeforeFault.releaseEventsJson));
  const candidateAfterFault = await tx.businessPack.findUniqueOrThrow({ where: { id: authored2.candidate.id } });
  assert.equal(candidateAfterFault.contentHash, candidateBeforeFault.contentHash);
  assert.equal(candidateAfterFault.enabled, false);

  await tx.businessPackRelease.update({ where: { id: release1.id }, data: { displayName: "illegal mutation" } });
  assert.fail("Release immutability trigger must reject UPDATE");
}

async function main() {
  assertLocalDatabaseTarget();
  process.env.ARENA_KNOWLEDGE_STORAGE_ROOT = fixtureRoot;
  let publicTransactionOwned = false;
  const transactionProbe = new Error("PUBLIC_TRANSACTION_PROBE");
  assert.throws(() => releases.publishReviewedRelease({
    $transaction() {
      publicTransactionOwned = true;
      throw transactionProbe;
    }
  }, {}), error => error === transactionProbe);
  assert.equal(publicTransactionOwned, true, "public Publish API must own the transaction boundary");
  const migrationRows = await prisma.$queryRawUnsafe(
    'SELECT migration_name, checksum, finished_at, rolled_back_at FROM "_prisma_migrations" WHERE migration_name = $1',
    migrationName
  );
  assert.equal(migrationRows.length, 1);
  assert.equal(migrationRows[0].checksum, crypto.createHash("sha256").update(fs.readFileSync(migrationPath)).digest("hex"));
  assert.ok(migrationRows[0].finished_at);
  assert.equal(migrationRows[0].rolled_back_at, null);

  const fixture = fixtureFactory.createOriginalMaterialsPilotFixture();
  assert.equal(fixture.syntheticOnly, true);
  assert.equal(fixture.cases.length, 10);
  const suffix = `${process.pid}-${Date.now()}`;
  const { included: knowledge1, policy } = await prepareKnowledge(fixture, suffix, 1);
  const { included: knowledge2 } = await prepareKnowledge(fixture, suffix, 2);
  assert.equal(knowledge1.length, 2);
  await assert.rejects(() => storage.readControlledKnowledgeFile("../README.md", policy), /controlled relative path|escapes/);
  assert.throws(() => storage.validateKnowledgeDescriptor({ fileName: "forbidden.pdf", fileSizeBytes: 1, storageRef: "forbidden.pdf" }, policy), /only supports/);
  assert.throws(() => storage.validateKnowledgeDescriptor({ fileName: "too-large.md", fileSizeBytes: policy.maxFileBytes + 1, storageRef: "too-large.md" }, policy), /exceeds/);

  const before = await historicalFingerprint();
  let immutableGuardObserved = false;
  try {
    await prisma.$transaction(tx => runAcceptanceWithinTransaction(tx, suffix, fixture, knowledge1, knowledge2), { timeout: 120000 });
    assert.fail("Sequence 2 acceptance transaction must abort on immutable Release mutation");
  } catch (error) {
    if (error?.code === "ERR_ASSERTION") throw error;
    assert.match(String(error?.message || error), /BusinessPackRelease evidence is immutable/);
    immutableGuardObserved = true;
  }
  assert.equal(immutableGuardObserved, true);
  const after = await historicalFingerprint();
  assert.equal(after, before, "Sequence 2 acceptance must not modify historical V1 business data");
  const residue = await Promise.all([
    prisma.project.count({ where: { id: { startsWith: "test-seq2-" } } }),
    prisma.businessPack.count({ where: { id: { startsWith: "test-seq2-" } } }),
    prisma.knowledgeSource.count({ where: { id: { startsWith: "test-seq2-" } } }),
    prisma.arenaSuite.count({ where: { id: { startsWith: "test-seq2-" } } }),
    prisma.arenaCase.count({ where: { id: { contains: suffix } } }),
    prisma.arenaRun.count({ where: { id: { startsWith: "test-seq2-" } } }),
    prisma.arenaResult.count({ where: { id: { startsWith: "test-seq2-" } } }),
    prisma.businessPackRelease.count({ where: { id: { startsWith: "test-seq2-" } } })
  ]);
  assert.deepEqual(residue, Array(residue.length).fill(0));
  console.log(JSON.stringify({
    status: "PASS_SEQUENCE_2",
    thinAuthoringPath: true,
    knowledgeInclusion: "PASS",
    knowledgeTraversalBlocked: true,
    knowledgeHashIntegrity: "PASS",
    snapshotDeterminism: "PASS",
    arenaCasesExecuted: 10,
    deterministicArena: "PASS",
    hardGates: "PASS_AND_FAILURE_BLOCKED",
    callerProvidedGatePassBlocked: true,
    gateReportTamperBlocked: true,
    gateReportRunMismatchBlocked: true,
    gateReportSnapshotMismatchBlocked: true,
    humanReview: "APPROVE_REJECT_MISSING_ENFORCED",
    staleApprovalBlocked: true,
    releaseImmutable: true,
    atomicPublishFaultRollback: true,
    orphanReleaseCount: 0,
    publishAutoActivated: false,
    explicitActivation: "PASS",
    concurrentActivationProtection: "PASS",
    rollbackByPointer: "PASS",
    historicalEvidencePreserved: true,
    crossBusinessPackLeakage: 0,
    candidateProductionIsolation: true,
    externalMessageSent: false,
    manualConfirmationPreserved: true,
    historicalBusinessDataModified: false,
    testResidue: 0
  }));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
