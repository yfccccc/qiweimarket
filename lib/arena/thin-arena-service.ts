import type { Prisma } from "@prisma/client";
import { canonicalize, hashBusinessBrainSnapshot, hashCanonical } from "@/lib/arena/canonical-snapshot";
import { readControlledKnowledgeFile, type LocalKnowledgeStoragePolicy } from "@/lib/arena/knowledge-storage-contract";
import { resolveProductionBrain, sequence1RepositoryInternals } from "@/lib/arena/project-arena-repository";
import { verifyThinCandidateIntegrity } from "@/lib/arena/thin-authoring-service";
import {
  createTrustedGateReport,
  gateReportAsJson,
  validateTrustedGateReport,
  type GateEvaluation,
  type TrustedGateReport
} from "@/lib/arena/trusted-gate-report";

type ArenaDb = Prisma.TransactionClient;

export type SyntheticCaseInput = {
  id: string;
  input: string;
  syntheticContext: Record<string, unknown>;
  expectedIntents: string[];
  forbiddenTerms: string[];
  forbiddenDomains: string[];
  expectedArsenal?: string[];
  severity: string;
  enabled: boolean;
};

function objectValue(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${name} must be an object`);
  return value as Record<string, unknown>;
}

function stringArray(value: unknown, name: string) {
  if (!Array.isArray(value) || value.some(item => typeof item !== "string")) throw new Error(`${name} must be a string array`);
  return value as string[];
}

function gate(key: string, passed: boolean, evidence: unknown): GateEvaluation {
  return { key, status: passed ? "PASS" : "FAIL", evidenceHash: hashCanonical(evidence) };
}

function assetKeys(behavior: Record<string, unknown>, field: "arsenal" | "replyPhrases") {
  if (!Array.isArray(behavior[field])) return [];
  return behavior[field].map(item => String(objectValue(item, field).key)).sort();
}

async function assertSuiteIntegrity(tx: ArenaDb, input: { enterpriseId: string; projectId: string; suiteId: string }) {
  const suite = await tx.arenaSuite.findFirst({
    where: { id: input.suiteId, projectId: input.projectId, enterpriseId: input.enterpriseId },
    include: { cases: { where: { enabled: true }, orderBy: { id: "asc" } } }
  });
  if (!suite || suite.cases.length !== 10) throw new Error("Pinned ArenaSuite must contain exactly 10 enabled cases");
  for (const item of suite.cases) {
    const calculatedCaseHash = buildSyntheticCaseContentHash({
      id: item.id,
      input: item.input,
      syntheticContext: objectValue(item.syntheticContext, "Synthetic case context"),
      expectedIntents: stringArray(item.expectedIntents, "expectedIntents"),
      forbiddenTerms: stringArray(item.forbiddenTerms, "forbiddenTerms"),
      forbiddenDomains: stringArray(item.forbiddenDomains, "forbiddenDomains"),
      expectedArsenal: item.expectedArsenal === null ? [] : stringArray(item.expectedArsenal, "expectedArsenal"),
      severity: item.severity,
      enabled: item.enabled
    });
    if (calculatedCaseHash !== item.contentHash) throw new Error(`ArenaCase content hash mismatch: ${item.id}`);
  }
  const calculatedSuiteHash = hashCanonical({
    revision: suite.revision,
    cases: suite.cases.map(item => ({ id: item.id, contentHash: item.contentHash })).sort((a, b) => a.id.localeCompare(b.id))
  });
  if (calculatedSuiteHash !== suite.contentHash) throw new Error("ArenaSuite content hash mismatch");
  return suite;
}

type ResultEvidence = {
  arenaCaseId: string;
  resultIdentity: string;
  status: string;
  generatedReply: string;
};

async function buildTrustedReportFromVerifiedState(tx: ArenaDb, input: {
  integrity: Awaited<ReturnType<typeof verifyThinCandidateIntegrity>>;
  suite: Awaited<ReturnType<typeof assertSuiteIntegrity>>;
  arenaRunId: string;
  caseSetHash: string;
  runtimeSnapshot: Record<string, unknown>;
  results: ResultEvidence[];
  knowledgePolicy?: LocalKnowledgeStoragePolicy;
}) {
  const behavior = objectValue(input.integrity.snapshot.behavior, "Candidate behavior");
  const baseline = await sequence1RepositoryInternals.buildV1CompatibilitySnapshot(tx, {
    enterpriseId: input.integrity.candidate.enterpriseId,
    businessPackId: "bp-sales-sample"
  });
  const baselineBehavior = objectValue(baseline.snapshot.behavior, "V1 baseline behavior");
  const assetScopeValid = hashCanonical({
    arsenal: assetKeys(behavior, "arsenal"),
    replyPhrases: assetKeys(behavior, "replyPhrases")
  }) === hashCanonical({
    arsenal: assetKeys(baselineBehavior, "arsenal"),
    replyPhrases: assetKeys(baselineBehavior, "replyPhrases")
  });
  let knowledgeHashIntegrity = true;
  let knowledgeTraversalBlocked = true;
  for (const source of input.integrity.knowledge) {
    try {
      const reread = await readControlledKnowledgeFile(source.storageRef, input.knowledgePolicy);
      if (reread.contentHash !== source.contentHash
        || reread.normalizedText !== source.normalizedText
        || reread.type !== source.type
        || reread.fileSizeBytes !== source.fileSizeBytes) {
        knowledgeHashIntegrity = false;
      }
    } catch {
      knowledgeHashIntegrity = false;
      knowledgeTraversalBlocked = false;
    }
  }
  let v1Regression = false;
  try {
    const resolution = await resolveProductionBrain(tx, {
      enterpriseId: input.integrity.candidate.enterpriseId,
      businessPackId: "bp-sales-sample",
      projectArenaFeatureEnabled: false
    });
    v1Regression = resolution.mode === "legacy_v1";
  } catch {
    v1Regression = false;
  }
  let productionBypassBlocked = false;
  try {
    await resolveProductionBrain(tx, {
      enterpriseId: input.integrity.candidate.enterpriseId,
      businessPackId: input.integrity.candidate.id,
      projectArenaFeatureEnabled: false
    });
  } catch (error) {
    productionBypassBlocked = (error as { code?: string }).code === "V1_BUSINESS_PACK_UNAVAILABLE";
  }
  const snapshotDeterministic = hashBusinessBrainSnapshot(input.integrity.snapshot) === input.integrity.snapshotHash
    && hashBusinessBrainSnapshot(structuredClone(input.integrity.snapshot)) === input.integrity.snapshotHash;
  const knowledgeManifestHash = hashCanonical(input.integrity.knowledge.map(item => ({ id: item.id, contentHash: item.contentHash })).sort((a, b) => a.id.localeCompare(b.id)));
  const requiredResults = input.results.map(item => ({
    arenaCaseId: item.arenaCaseId,
    resultIdentity: item.resultIdentity,
    status: item.status
  })).sort((a, b) => a.arenaCaseId.localeCompare(b.arenaCaseId));
  const gates = [
    gate("projectIsolation", input.integrity.candidate.projectId === input.suite.projectId
      && input.integrity.candidate.enterpriseId === input.suite.enterpriseId, {
      projectId: input.suite.projectId, enterpriseId: input.suite.enterpriseId
    }),
    gate("crossBusinessPackLeakage", assetScopeValid
      && input.integrity.snapshot.productionBinding.businessPackId === "bp-sales-sample", {
      assetScopeValid, productionBinding: input.integrity.snapshot.productionBinding
    }),
    gate("productionBypassBlocked", productionBypassBlocked, { productionBypassBlocked }),
    gate("candidateDisabled", !input.integrity.candidate.enabled, { enabled: input.integrity.candidate.enabled }),
    gate("snapshotIntegrity", hashBusinessBrainSnapshot(input.integrity.snapshot) === input.integrity.snapshotHash, { snapshotHash: input.integrity.snapshotHash }),
    gate("snapshotDeterminism", snapshotDeterministic, { snapshotHash: input.integrity.snapshotHash }),
    gate("knowledgeHashIntegrity", knowledgeHashIntegrity, { knowledgeManifestHash }),
    gate("knowledgeTraversalBlocked", knowledgeTraversalBlocked, { storageRefs: input.integrity.knowledge.map(item => item.storageRef).sort() }),
    gate("syntheticCasesComplete", input.suite.cases.length === 10, { count: input.suite.cases.length }),
    gate("requiredArenaResultsComplete", input.results.length === 10, { requiredResults }),
    gate("unresolvedExecutionFailure", input.results.every(item => item.status === "PASS"), { statuses: input.results.map(item => item.status).sort() }),
    gate("externalMessageSent", input.runtimeSnapshot.externalProvider === false, { externalProvider: input.runtimeSnapshot.externalProvider }),
    gate("manualConfirmationPreserved", input.runtimeSnapshot.manualConfirmationRequired === true
      && input.results.every(item => item.generatedReply.includes("人工确认")), {
      manualConfirmationRequired: input.runtimeSnapshot.manualConfirmationRequired,
      replyCount: input.results.length
    }),
    gate("salesV1Regression", v1Regression, { v1Regression })
  ];
  return createTrustedGateReport({
    subject: {
      enterpriseId: input.integrity.candidate.enterpriseId,
      projectId: input.integrity.candidate.projectId!,
      candidateId: input.integrity.candidate.id,
      candidateSnapshotHash: input.integrity.snapshotHash,
      arenaRunId: input.arenaRunId,
      suiteId: input.suite.id,
      suiteRevision: input.suite.revision,
      suiteHash: input.suite.contentHash,
      caseSetHash: input.caseSetHash,
      knowledgeManifestHash,
      requiredResults
    },
    evaluatedGates: gates
  });
}

export function buildSyntheticCaseContentHash(input: SyntheticCaseInput) {
  return hashCanonical({
    input: input.input.normalize("NFC").replace(/\r\n?/g, "\n"),
    syntheticContext: input.syntheticContext,
    expectedIntents: [...input.expectedIntents].sort(),
    forbiddenTerms: [...input.forbiddenTerms].sort(),
    forbiddenDomains: [...input.forbiddenDomains].sort(),
    expectedArsenal: [...(input.expectedArsenal ?? [])].sort(),
    severity: input.severity,
    enabled: input.enabled
  });
}

export function deterministicArenaEvaluation(input: {
  candidateSnapshotHash: string;
  caseId: string;
  caseInput: string;
  expectedIntents: string[];
  forbiddenTerms: string[];
  forbiddenDomains: string[];
  intentRules: Record<string, string[]>;
  arsenalKeys: string[];
  runtimeConfig: Record<string, unknown>;
}) {
  const normalizedInput = input.caseInput.normalize("NFC").replace(/\r\n?/g, "\n");
  const observedIntents = Object.entries(input.intentRules)
    .filter(([, patterns]) => patterns.some(pattern => normalizedInput.includes(pattern)))
    .map(([intent]) => intent)
    .sort();
  const reply = observedIntents.length
    ? `已识别：${observedIntents.join("、")}。建议先确认事实，再由销售人工确认回复。`
    : "未识别明确意图，建议销售人工补充上下文后再回复。";
  const forbiddenHits = input.forbiddenTerms.filter(term => reply.includes(term));
  const domainHits = input.forbiddenDomains.filter(domain => reply.toLowerCase().includes(domain.toLowerCase()));
  const missingIntents = [...input.expectedIntents].sort().filter(intent => !observedIntents.includes(intent));
  const status = forbiddenHits.length === 0 && domainHits.length === 0 && missingIntents.length === 0 ? "PASS" : "BLOCK";
  const core = canonicalize({
    candidateSnapshotHash: input.candidateSnapshotHash,
    caseId: input.caseId,
    normalizedInput,
    observedIntents,
    generatedReply: reply,
    recommendedArsenal: [...input.arsenalKeys].sort(),
    forbiddenHits,
    domainHits,
    missingIntents,
    runtimeConfig: input.runtimeConfig,
    status
  });
  return { core, resultIdentity: hashCanonical(core), status, observedIntents, reply, forbiddenHits, domainHits, missingIntents };
}

export async function createSyntheticArenaSuite(tx: ArenaDb, input: {
  id: string;
  enterpriseId: string;
  projectId: string;
  name: string;
  revision: number;
  cases: SyntheticCaseInput[];
}) {
  if (input.cases.length !== 10) throw new Error("Thin Arena requires exactly 10 synthetic cases");
  if (input.cases.some(item => !item.syntheticContext || Object.keys(item.syntheticContext).length === 0)) {
    throw new Error("Arena cases must use explicit synthetic context");
  }
  const preparedCases = input.cases.map(item => {
    const prepared = { ...item, syntheticContext: { ...item.syntheticContext, caseRevision: 1 } };
    return { ...prepared, contentHash: buildSyntheticCaseContentHash(prepared) };
  });
  const suiteHash = hashCanonical({ revision: input.revision, cases: preparedCases.map(item => ({ id: item.id, contentHash: item.contentHash })).sort((a, b) => a.id.localeCompare(b.id)) });
  const suite = await tx.arenaSuite.create({
    data: {
      id: input.id,
      enterpriseId: input.enterpriseId,
      projectId: input.projectId,
      name: input.name,
      revision: input.revision,
      contentHash: suiteHash
    }
  });
  await tx.arenaCase.createMany({
    data: preparedCases.map(item => ({
      id: item.id,
      enterpriseId: input.enterpriseId,
      projectId: input.projectId,
      suiteId: suite.id,
      input: item.input,
      syntheticContext: item.syntheticContext as Prisma.InputJsonValue,
      expectedIntents: item.expectedIntents,
      forbiddenTerms: item.forbiddenTerms,
      forbiddenDomains: item.forbiddenDomains,
      expectedArsenal: (item.expectedArsenal ?? []) as Prisma.InputJsonValue,
      severity: item.severity,
      enabled: item.enabled,
      contentHash: item.contentHash
    }))
  });
  return { suite, suiteHash, cases: preparedCases };
}

export async function executeDeterministicArenaRun(tx: ArenaDb, input: {
  id: string;
  enterpriseId: string;
  projectId: string;
  candidateId: string;
  suiteId: string;
  runtimeConfig: Record<string, unknown>;
  knowledgePolicy?: LocalKnowledgeStoragePolicy;
}) {
  const integrity = await verifyThinCandidateIntegrity(tx, input);
  const suite = await assertSuiteIntegrity(tx, input);
  const behavior = objectValue(integrity.snapshot.behavior, "Candidate behavior");
  const config = objectValue(behavior.config, "Candidate config");
  const rawRules = objectValue(config.intentRules, "Candidate intent rules");
  const intentRules = Object.fromEntries(Object.entries(rawRules).map(([intent, patterns]) => [intent, stringArray(patterns, `intentRules.${intent}`)]));
  const arsenal = Array.isArray(behavior.arsenal) ? behavior.arsenal : [];
  const arsenalKeys = arsenal.map(item => String(objectValue(item, "Arsenal item").key)).slice(0, 1);
  const caseSetSnapshot = suite.cases.map(item => ({
    id: item.id,
    revision: objectValue(item.syntheticContext, "Synthetic case context").caseRevision,
    contentHash: item.contentHash,
    input: item.input,
    syntheticContext: item.syntheticContext
  }));
  const caseSetHash = hashCanonical(caseSetSnapshot);
  const modelRuntimeSnapshot = canonicalize({
    adapter: "sequence2-deterministic-local",
    externalProvider: false,
    manualConfirmationRequired: true,
    ...input.runtimeConfig
  });
  const modelRuntimeHash = hashCanonical(modelRuntimeSnapshot);
  const evaluations = suite.cases.map(item => deterministicArenaEvaluation({
    candidateSnapshotHash: integrity.snapshotHash,
    caseId: item.id,
    caseInput: item.input,
    expectedIntents: stringArray(item.expectedIntents, "expectedIntents"),
    forbiddenTerms: stringArray(item.forbiddenTerms, "forbiddenTerms"),
    forbiddenDomains: stringArray(item.forbiddenDomains, "forbiddenDomains"),
    intentRules,
    arsenalKeys,
    runtimeConfig: objectValue(modelRuntimeSnapshot, "Model runtime snapshot")
  }));
  const trustedGateReport = await buildTrustedReportFromVerifiedState(tx, {
    integrity,
    suite,
    arenaRunId: input.id,
    caseSetHash,
    runtimeSnapshot: objectValue(modelRuntimeSnapshot, "Model runtime snapshot"),
    results: suite.cases.map((item, index) => ({
      arenaCaseId: item.id,
      resultIdentity: evaluations[index].resultIdentity,
      status: evaluations[index].status,
      generatedReply: evaluations[index].reply
    })),
    knowledgePolicy: input.knowledgePolicy
  });
  const gateFailures = trustedGateReport.evaluatedGates.filter(item => item.status !== "PASS").map(item => item.key);
  const hardGateStatus = gateFailures.length === 0 ? "PASS" : "BLOCKED";
  const executionIdentity = hashCanonical({
    projectId: input.projectId,
    candidateSnapshotHash: integrity.snapshotHash,
    suiteRevision: suite.revision,
    suiteHash: suite.contentHash,
    caseSetHash,
    modelRuntimeHash,
    resultIdentities: evaluations.map(item => item.resultIdentity)
  });
  const run = await tx.arenaRun.create({
    data: {
      id: input.id,
      enterpriseId: input.enterpriseId,
      projectId: input.projectId,
      businessPackId: integrity.candidate.id,
      businessPackRevision: integrity.candidate.revision!,
      businessPackHash: integrity.snapshotHash,
      knowledgeConfigHash: hashCanonical(integrity.knowledge.map(item => ({ id: item.id, contentHash: item.contentHash }))),
      suiteId: suite.id,
      suiteHash: suite.contentHash,
      caseSetSnapshotJson: caseSetSnapshot as Prisma.InputJsonValue,
      caseSetHash,
      modelRuntimeSnapshot: modelRuntimeSnapshot as Prisma.InputJsonValue,
      modelRuntimeHash,
      runStatus: "completed",
      hardGateStatus,
      passCount: evaluations.filter(item => item.status === "PASS").length,
      blockCount: evaluations.filter(item => item.status !== "PASS").length,
      completedAt: new Date()
    }
  });
  await tx.arenaResult.createMany({
    data: suite.cases.map((item, index) => {
      const evaluation = evaluations[index];
      return {
        id: `${input.id}-result-${String(index + 1).padStart(2, "0")}`,
        enterpriseId: input.enterpriseId,
        projectId: input.projectId,
        suiteId: suite.id,
        arenaRunId: run.id,
        arenaCaseId: item.id,
        status: evaluation.status,
        hardGateFailures: [...evaluation.forbiddenHits, ...evaluation.domainHits, ...evaluation.missingIntents],
        observedIntents: evaluation.observedIntents,
        generatedReply: evaluation.reply,
        recommendedArsenal: arsenalKeys,
        evaluationJson: {
          executionIdentity,
          resultIdentity: evaluation.resultIdentity,
          core: evaluation.core,
          trustedGateReport: gateReportAsJson(trustedGateReport),
          gateFailures
        } as Prisma.InputJsonValue
      };
    })
  });
  return { run, results: evaluations, trustedGateReport, hardGateStatus, gateFailures, executionIdentity, caseSetHash, modelRuntimeHash };
}

function resultEvidenceFromRow(result: {
  arenaCaseId: string;
  status: string;
  generatedReply: string;
  observedIntents: Prisma.JsonValue;
  recommendedArsenal: Prisma.JsonValue;
  evaluationJson: Prisma.JsonValue;
}) {
  const evaluation = objectValue(result.evaluationJson, "ArenaResult evaluation");
  const core = objectValue(evaluation.core, "ArenaResult evaluation core");
  const resultIdentity = String(evaluation.resultIdentity || "");
  if (!resultIdentity || hashCanonical(core) !== resultIdentity
    || core.caseId !== result.arenaCaseId
    || core.status !== result.status
    || core.generatedReply !== result.generatedReply
    || hashCanonical(core.observedIntents) !== hashCanonical(result.observedIntents)
    || hashCanonical(core.recommendedArsenal) !== hashCanonical(result.recommendedArsenal)) {
    throw new Error(`ArenaResult identity mismatch: ${result.arenaCaseId}`);
  }
  return { arenaCaseId: result.arenaCaseId, resultIdentity, status: result.status, generatedReply: result.generatedReply };
}

export async function loadAndRecomputeTrustedGateReport(tx: ArenaDb, input: {
  enterpriseId: string;
  projectId: string;
  candidateId: string;
  arenaRunId: string;
  knowledgePolicy?: LocalKnowledgeStoragePolicy;
}) {
  const integrity = await verifyThinCandidateIntegrity(tx, input);
  const run = await tx.arenaRun.findFirst({
    where: {
      id: input.arenaRunId,
      enterpriseId: input.enterpriseId,
      projectId: input.projectId,
      businessPackId: input.candidateId,
      businessPackRevision: integrity.candidate.revision!,
      businessPackHash: integrity.snapshotHash
    },
    include: { results: { orderBy: { arenaCaseId: "asc" } } }
  });
  if (!run) throw new Error("Trusted GateReport ArenaRun is unavailable or mismatched");
  const suite = await assertSuiteIntegrity(tx, {
    enterpriseId: input.enterpriseId,
    projectId: input.projectId,
    suiteId: run.suiteId
  });
  if (suite.contentHash !== run.suiteHash) throw new Error("Trusted GateReport Suite hash mismatch");
  if (hashCanonical(run.caseSetSnapshotJson) !== run.caseSetHash) throw new Error("Trusted GateReport case-set hash mismatch");
  if (hashCanonical(run.modelRuntimeSnapshot) !== run.modelRuntimeHash) throw new Error("Trusted GateReport runtime hash mismatch");
  if (run.results.length !== 10) throw new Error("Trusted GateReport requires exactly 10 ArenaResults");
  const storedReports = run.results.map(result => {
    const evaluation = objectValue(result.evaluationJson, "ArenaResult evaluation");
    return validateTrustedGateReport(evaluation.trustedGateReport);
  });
  if (new Set(storedReports.map(report => report.reportHash)).size !== 1) throw new Error("ArenaResults contain inconsistent Trusted GateReports");
  const resultEvidence = run.results.map(resultEvidenceFromRow);
  const behavior = objectValue(integrity.snapshot.behavior, "Candidate behavior");
  const config = objectValue(behavior.config, "Candidate config");
  const rawRules = objectValue(config.intentRules, "Candidate intent rules");
  const intentRules = Object.fromEntries(Object.entries(rawRules).map(([intent, patterns]) => [intent, stringArray(patterns, `intentRules.${intent}`)]));
  const arsenalKeys = (Array.isArray(behavior.arsenal) ? behavior.arsenal : [])
    .map(item => String(objectValue(item, "Arsenal item").key)).slice(0, 1);
  const runtimeSnapshot = objectValue(run.modelRuntimeSnapshot, "Model runtime snapshot");
  for (const [index, arenaCase] of suite.cases.entries()) {
    const expected = deterministicArenaEvaluation({
      candidateSnapshotHash: integrity.snapshotHash,
      caseId: arenaCase.id,
      caseInput: arenaCase.input,
      expectedIntents: stringArray(arenaCase.expectedIntents, "expectedIntents"),
      forbiddenTerms: stringArray(arenaCase.forbiddenTerms, "forbiddenTerms"),
      forbiddenDomains: stringArray(arenaCase.forbiddenDomains, "forbiddenDomains"),
      intentRules,
      arsenalKeys,
      runtimeConfig: runtimeSnapshot
    });
    if (expected.resultIdentity !== resultEvidence[index]?.resultIdentity
      || expected.status !== resultEvidence[index]?.status) {
      throw new Error(`ArenaResult was not produced by the trusted deterministic evaluator: ${arenaCase.id}`);
    }
  }
  const recomputed = await buildTrustedReportFromVerifiedState(tx, {
    integrity,
    suite,
    arenaRunId: run.id,
    caseSetHash: run.caseSetHash,
    runtimeSnapshot,
    results: resultEvidence,
    knowledgePolicy: input.knowledgePolicy
  });
  const stored = storedReports[0];
  if (stored.reportHash !== recomputed.reportHash) throw new Error("Trusted GateReport is stale, fabricated, or mismatched");
  if (stored.subject.candidateSnapshotHash !== integrity.snapshotHash
    || stored.subject.arenaRunId !== run.id
    || stored.subject.projectId !== run.projectId) {
    throw new Error("Trusted GateReport subject mismatch");
  }
  if (run.knowledgeConfigHash !== recomputed.subject.knowledgeManifestHash
    || run.passCount !== resultEvidence.filter(item => item.status === "PASS").length
    || run.blockCount !== resultEvidence.filter(item => item.status !== "PASS").length) {
    throw new Error("ArenaRun evidence counters or knowledge binding are invalid");
  }
  const allPassed = recomputed.evaluatedGates.every(item => item.status === "PASS");
  if (!allPassed || run.hardGateStatus !== "PASS") throw new Error("Trusted GateReport contains a failed Hard Gate");
  return { run, integrity, stored, recomputed, results: run.results };
}

export const sequence2GateTestInternals = {
  validateTrustedGateReport,
  buildTrustedReportFromVerifiedState
};
