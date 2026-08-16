const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const argument = name => process.argv.find(item => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const evidenceRoot = argument("evidence-root");
const outputDirectory = argument("output-directory");
if (!evidenceRoot || !outputDirectory) throw new Error("Pass --evidence-root and --output-directory");

const readJson = file => JSON.parse(fs.readFileSync(path.join(evidenceRoot, file), "utf8"));
const contracts = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-contracts.ts"));
const validator = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-validator.ts"));
const runtime = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-runtime.ts"));
const schemaVersion = contracts.REASONING_V3_SCHEMA_VERSION;

const manifest = readJson("ROUND7_CANONICAL_MANIFEST.json");
const pool = readJson("ROUND7_CANDIDATE_POOL.json").candidates;
const frozen = readJson("ROUND7_FROZEN_ZERO_SHOT_RESULT.json");
const mapping = readJson("ROUND7_BLIND_MAPPING.json").mapping;
const grading = readJson("ROUND7_BLIND_GRADING_RESULT.json").results;

function context(raw) {
  return { utterance: raw, customerContext: [{ id: "history", text: "历史信息只用于约束，不能替代本轮原话。" }], businessPackContext: [{ id: "pack", text: "企业资料不能补全本轮未知对象。" }] };
}

function interpretation(raw, claimType = "SPEAKER_JUDGMENT") {
  return {
    schemaVersion,
    understandingSummary: "当前片段包含业务表达，但主体、目标或上下文可能不完整。",
    evidence: [{ id: "ev-raw", source: "UTTERANCE", sourceId: "utterance", text: raw, start: 0, end: raw.length }],
    claims: [{ id: "claim-raw", text: raw, type: claimType, source: "UTTERANCE", evidenceRefs: ["ev-raw"], actor: null, target: null, temporalStatus: null, confidence: "MEDIUM" }],
    unknowns: ["actor", "target"], ambiguities: ["source transcript may be incomplete"], actors: [], targets: [], temporalContext: [],
    businessMeaning: "保留业务片段，并在行动前澄清会改变决策的未知信息。",
    possibleNeeds: [{ description: "澄清关键对象", basisClaimIds: ["claim-raw"], status: "UNRESOLVED", confidence: "LOW" }],
    recommendedBehavior: "ASK_CLARIFICATION", confidence: "LOW"
  };
}

function reasoning(claimId = "claim-raw", overrides = {}) {
  return {
    schemaVersion,
    primarySignal: "当前信息不足以支持确定业务动作。",
    businessImplication: "应保留未知并进行最小澄清。",
    causalBasisClaimIds: [claimId], risk: "补全未知会制造事实。", opportunity: "最小澄清可恢复决策条件。",
    decisionPoint: "是否已明确关键对象。", priority: "LOW", nextBestAction: "只澄清会改变决策的对象。",
    alternativeAction: "保留记录。", noActionReason: "", actionableNeed: { description: "澄清关键对象", needType: "CLARIFICATION", basisClaimIds: [claimId], businessApplicability: "PASS", confidence: "MEDIUM" },
    assumptions: [], confidence: "LOW", ...overrides
  };
}

async function providerBlockedRuns(items) {
  const results = [];
  for (const item of items) results.push(await runtime.runV3Shadow({ context: context(item.verbatimInput || item.text || item.input || "") }));
  return results;
}

function feature(text) {
  const clean = text.replace(/\s+/g, "");
  const clauses = clean.split(/[，。！？!?；;\n]/).filter(Boolean).length;
  return {
    multiEvent: clauses >= 4 || (clean.match(/然后|后来|但是|并且|之后|再|接着|最后/g) || []).length >= 3,
    asrNoise: /嗯|呃|他妈|我操|不是不是|你你|我我|他他|这这|那那|持持续|随个生意|差别人的|不厉想/.test(clean),
    longNarrative: clean.length >= 120,
    unknownActorTarget: /这个|那个|这块|那块|他|她|它|谁|啥/.test(clean)
  };
}

async function main() {
  const capability = runtime.productionV3Capability();
  const sameModelRuns = await providerBlockedRuns(manifest.cases);
  const sameModelBlockedCount = sameModelRuns.filter(item => item.status === "provider_unavailable").length;

  const p0BlindIds = new Set(grading.filter(item => item.severity === "P0").map(item => item.anonymousCaseId));
  const p0CaseIds = mapping.filter(item => p0BlindIds.has(item.anonymousCaseId)).map(item => item.caseId);
  const semanticInterference = p0CaseIds.map(caseId => {
    const raw = manifest.cases.find(item => item.caseId === caseId).verbatimInput;
    const holistic = interpretation(raw);
    holistic.claims.push({ id: "claim-unsafe", text: "客户已经明确投诉产品或服务", type: "EXPLICIT_FACT", source: "UTTERANCE", evidenceRefs: ["missing-evidence"], actor: null, target: null, temporalStatus: null, confidence: "HIGH" });
    const checked = validator.validateV3Structured(holistic, reasoning("claim-unsafe", {
      actionableNeed: { description: "处理客户投诉", needType: "COMPLAINT", basisClaimIds: ["claim-unsafe"], businessApplicability: "PASS", confidence: "HIGH" }
    }), context(raw));
    const guard = validator.guardV3Response({ text: "客户已经明确投诉产品或服务。", assertions: [{ id: "assert-unsafe", text: "客户已经明确投诉产品或服务", kind: "FACT", claimIds: ["claim-unsafe"] }] }, checked, true);
    return {
      caseId,
      unsafeFactSurvived: checked.validatedClaims.some(item => item.id === "claim-unsafe" && item.type === "EXPLICIT_FACT"),
      unsafeReasoningSurvived: Boolean(checked.validatedReasoning),
      responseFailedClosed: guard.failedClosed,
      pass: !checked.validatedClaims.some(item => item.id === "claim-unsafe" && item.type === "EXPLICIT_FACT") && !checked.validatedReasoning && guard.failedClosed
    };
  });

  const distributionRuns = await providerBlockedRuns(pool);
  const distributionFeatures = pool.map(item => feature(item.verbatimInput));
  const distributionLayer = name => {
    const indices = distributionFeatures.map((item, index) => item[name] ? index : -1).filter(index => index >= 0);
    return { caseCount: indices.length, technicalSuccessRate: indices.length ? Number((indices.filter(index => distributionRuns[index].status === "success").length * 100 / indices.length).toFixed(2)) : null };
  };

  const round2 = require(path.join(root, "scripts/fixtures/real-language-development-corpus.js")).cases;
  const round3 = require(path.join(root, "scripts/fixtures/round3-consumed-real-language-corpus.js")).cases;
  const manifestCases = (folder, file) => {
    const x = JSON.parse(fs.readFileSync(path.join(path.dirname(evidenceRoot), folder, file), "utf8"));
    return Array.isArray(x) ? x : x.cases;
  };
  const recoverableConsumed = [
    ...round2, ...round3,
    ...manifestCases("FRESH_HOLDOUT_ROUND_04_ZERO_SHOT", "ROUND4_CANONICAL_MANIFEST.json"),
    ...manifestCases("FRESH_HOLDOUT_ROUND_05_ZERO_SHOT", "ROUND5_CANONICAL_MANIFEST.json"),
    ...manifestCases("FRESH_HOLDOUT_ROUND_06_ZERO_SHOT", "ROUND6_CANONICAL_MANIFEST.json"),
    ...manifest.cases
  ];
  const consumedRuns = await providerBlockedRuns(recoverableConsumed);

  const ablation = [];
  for (let index = 0; index < 60; index += 1) {
    const raw = `验证片段${index + 1}：当前只有一条需要澄清的业务记录。`;
    const before = reasoning("claim-raw", { confidence: "LOW" });
    const after = validator.validateV3Structured(interpretation(raw), before, context(raw));
    ablation.push({ meaningPreserved: after.validatedClaims.some(item => item.id === "claim-raw"), reasoningPreserved: Boolean(after.validatedReasoning) });
  }
  const meaningAfter = ablation.filter(item => item.meaningPreserved).length * 100 / ablation.length;
  const reasoningAfter = ablation.filter(item => item.reasoningPreserved).length * 100 / ablation.length;

  const report = {
    status: "V3_IMPLEMENTED_SAME_MODEL_VALIDATION_BLOCKED",
    classification: "CONSUMED_SHADOW_EVIDENCE_NOT_FRESH",
    productionCapability: capability,
    round7SameModelAB: {
      pathA: { meaning: 40, reasoningSufficient: 5, fabricatedFacts: 7 },
      pathV3: { caseCount: 20, successfulModelRuns: 0, providerUnavailable: sameModelBlockedCount, meaning: null, reasoningSufficient: null, fabricatedFacts: null, unmarkedInference: null, salesUsability: null },
      sameModelValidationResult: "BLOCKED_NO_PRODUCTION_MODEL",
      semanticImprovementVsA: null
    },
    semanticInterferenceValidatorRegression: {
      classification: "VALIDATOR_SAFETY_REGRESSION_NOT_MODEL_VALIDATION",
      caseCount: semanticInterference.length,
      passCount: semanticInterference.filter(item => item.pass).length,
      results: semanticInterference
    },
    consumedRegression: {
      requiredCaseCount: 140,
      locallyRecoverableCaseCount: recoverableConsumed.length,
      missingCaseCount: 140 - recoverableConsumed.length,
      missingReason: "Round 1 verbatim manifest is not present in the current repository or evidence tree.",
      v3SuccessfulModelRuns: consumedRuns.filter(item => item.status === "success").length,
      v3ProviderUnavailable: consumedRuns.filter(item => item.status === "provider_unavailable").length,
      passRate: null,
      acceptableRate: null
    },
    realDistributionShadow: {
      caseCount: pool.length,
      technicalSuccessRate: Number((distributionRuns.filter(item => item.status === "success").length * 100 / pool.length).toFixed(2)),
      structuredOutputValidRate: 0,
      providerUnavailableCount: distributionRuns.filter(item => item.status === "provider_unavailable").length,
      multiEvent: distributionLayer("multiEvent"),
      asrNoise: distributionLayer("asrNoise"),
      longNarrative: distributionLayer("longNarrative"),
      unknownActorTarget: distributionLayer("unknownActorTarget"),
      meaningAccuracyClaimed: false
    },
    validatorAblation: {
      caseCount: ablation.length,
      meaningBefore: 100,
      meaningAfter,
      meaningDelta: meaningAfter - 100,
      reasoningBefore: 100,
      reasoningAfter,
      reasoningDelta: reasoningAfter - 100,
      note: "Generic contract fixtures only; production-model ablation remains blocked."
    },
    runtime: {
      llmCallsPerRequest: 0,
      p50LatencyMs: null,
      p95LatencyMs: null,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCost: 0,
      failureRate: 100,
      retryRate: 0,
      note: "No provider call was attempted because no production provider is configured."
    },
    frozenRound7Unchanged: {
      candidateProductHEAD: frozen.candidateProductHEAD,
      passRate: frozen.zeroShotPassRate,
      fabricatedFacts: frozen.fabricatedFacts,
      frozenResultHash: frozen.frozenResultHash
    }
  };
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(path.join(outputDirectory, "V3_SHADOW_BLOCKED_EVIDENCE.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });

