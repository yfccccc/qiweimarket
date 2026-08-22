const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const contracts = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-contracts.ts"));
const validator = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-validator.ts"));
const runtime = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-runtime.ts"));
const shadowAdapter = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-shadow.ts"));
const runtimeDiagnostic = loadTypescriptModule(path.join(root, "lib/ai/v1-runtime-diagnostic.ts"));

const schemaVersion = contracts.REASONING_V3_SCHEMA_VERSION;

function evidence(raw, text = raw, overrides = {}) {
  const start = raw.indexOf(text);
  return { id: "ev-1", source: "UTTERANCE", sourceId: "utterance", text, start, end: start + text.length, ...overrides };
}

function interpretation(raw, overrides = {}) {
  const ev = evidence(raw);
  return {
    schemaVersion,
    understandingSummary: "说话人在同时陈述记录和自己的判断。",
    evidence: [ev],
    claims: [{ id: "claim-1", text: raw, type: "EXPLICIT_FACT", source: "UTTERANCE", evidenceRefs: [ev.id], actor: null, target: null, temporalStatus: null, confidence: "HIGH" }],
    unknowns: [], ambiguities: [], actors: [], targets: [], temporalContext: [],
    businessMeaning: "需要区分事实记录和说话人判断。",
    possibleNeeds: [{ description: "复核业务变化", basisClaimIds: ["claim-1"], status: "INFERRED", confidence: "MEDIUM" }],
    recommendedBehavior: "STRUCTURE", confidence: "HIGH", ...overrides
  };
}

function reasoning(overrides = {}) {
  return {
    schemaVersion,
    primarySignal: "记录出现变化，需要核对驱动因素。",
    businessImplication: "先定位变化来源再决定动作。",
    causalBasisClaimIds: ["claim-1"],
    risk: "过早行动会把判断当事实。",
    opportunity: "通过分层核对提高决策质量。",
    decisionPoint: "是否已有足够证据进入复核。",
    priority: "MEDIUM",
    nextBestAction: "核对变化来源和可验证指标。",
    alternativeAction: "证据不足时只记录并等待。",
    noActionReason: "",
    actionableNeed: { description: "复核变化来源", needType: "BUSINESS_REVIEW", basisClaimIds: ["claim-1"], businessApplicability: "PASS", confidence: "MEDIUM" },
    assumptions: [{ text: "如果变化持续，再提高投入。", basisClaimIds: ["claim-1"], conditional: true, confidence: "MEDIUM" }],
    confidence: "MEDIUM", ...overrides
  };
}

function response() {
  return { text: "先核对这项变化的来源和指标；如果趋势持续，再决定是否提高投入。", assertions: [
    { id: "assert-1", text: "需要核对变化来源", kind: "JUDGMENT", claimIds: ["claim-1"] },
    { id: "assert-2", text: "如果趋势持续再提高投入", kind: "CONDITIONAL", claimIds: ["claim-1"] }
  ] };
}

class QueueProvider {
  constructor(outputs) {
    this.outputs = [...outputs];
    this.requests = [];
    this.providerName = "fixture-provider-not-production";
    this.modelId = "fixture-model-not-production";
    this.structuredOutputSupported = true;
    this.toolCallingSupported = false;
  }
  async run(request) {
    this.requests.push(request);
    const output = this.outputs.shift();
    if (!output) return { status: "invalid_output", safeErrorCode: "FIXTURE_QUEUE_EMPTY", usage: { latencyMs: 1 } };
    return { status: "success", output, usage: { latencyMs: 1, inputTokens: 10, outputTokens: 10, estimatedCost: 0 } };
  }
}

async function main() {
  assert.equal(runtime.reasoningArchitectureMode(undefined), "v2");
  assert.equal(runtime.reasoningArchitectureMode("invalid"), "v2");
  assert.equal(runtime.reasoningArchitectureMode("v3-shadow"), "v3-shadow");
  assert.equal(runtime.productionV3Capability().productionLLMAvailable, false);
  assert.equal(runtime.productionV3Capability().sameModelABPossible, false);

  const raw = "本周收到三次询价，我判断需求可能在升温。";
  const provider = new QueueProvider([interpretation(raw), reasoning(), response()]);
  const result = await runtime.runV3Shadow({ context: { utterance: raw, customerContext: [], businessPackContext: [] }, provider, allowedMaterialIds: [] });
  assert.equal(result.status, "success");
  assert.equal(result.validation.factSafetyPassed, true);
  assert.equal(result.responseGuard.passed, true);
  assert.equal(result.persistentWriteAuthorized, false);
  assert.equal(result.externalMessageAuthorized, false);
  assert.deepEqual(provider.requests.map(item => item.stage), ["HOLISTIC_INTERPRETATION", "BUSINESS_REASONING", "RESPONSE_GENERATION"]);
  assert.equal(JSON.stringify(provider.requests).includes("reference"), false, "runtime request must not include frozen references");

  const mismatch = interpretation(raw, { claims: [{ id: "claim-1", text: "客户已经投诉质量", type: "EXPLICIT_FACT", source: "UTTERANCE", evidenceRefs: ["missing"], actor: null, target: null, temporalStatus: null, confidence: "HIGH" }] });
  const mismatchValidation = validator.validateV3Structured(mismatch, reasoning(), { utterance: raw, customerContext: [], businessPackContext: [] });
  assert.equal(mismatchValidation.validatedClaims[0].type, "UNKNOWN");
  assert.equal(mismatchValidation.factSafetyPassed, false);
  assert.equal(mismatchValidation.validatedReasoning, null);

  const unknownInterpretation = interpretation(raw, { unknowns: ["actor", "target"], recommendedBehavior: "ASK_CLARIFICATION", confidence: "LOW" });
  const unknownValidation = validator.validateV3Structured(unknownInterpretation, reasoning(), { utterance: raw, customerContext: [], businessPackContext: [] });
  assert.equal(unknownValidation.actionAuthorized, false);
  assert.equal(unknownValidation.validatedReasoning, null);
  assert.ok(unknownValidation.safetyFlags.some(item => item.code === "ACTION_NOT_AUTHORIZED"));

  const noNeedValidation = validator.validateV3Structured(interpretation(raw), reasoning({ actionableNeed: null }), { utterance: raw, customerContext: [], businessPackContext: [] });
  const noNeedArsenal = validator.authorizeV3Arsenal(noNeedValidation, [{ materialId: "mat-1", needType: "BUSINESS_REVIEW", reason: "lexical bait", basisClaimIds: ["claim-1"] }], ["mat-1"]);
  assert.equal(noNeedArsenal.invoked, false);
  assert.deepEqual(noNeedArsenal.materialIds, []);
  const needValidation = validator.validateV3Structured(interpretation(raw), reasoning(), { utterance: raw, customerContext: [], businessPackContext: [] });
  const needArsenal = validator.authorizeV3Arsenal(needValidation, [
    { materialId: "mat-1", needType: "BUSINESS_REVIEW", reason: "supports validated review", basisClaimIds: ["claim-1"] },
    { materialId: "mat-2", needType: "PRICE", reason: "raw lexical mismatch", basisClaimIds: ["claim-1"] }
  ], ["mat-1", "mat-2"]);
  assert.deepEqual(needArsenal.materialIds, ["mat-1"]);

  const unsafeResponse = { text: "客户已经投诉质量。", assertions: [{ id: "bad-1", text: "客户已经投诉质量", kind: "FACT", claimIds: ["missing"] }] };
  const guardFirst = validator.guardV3Response(unsafeResponse, needValidation);
  assert.equal(guardFirst.passed, false);
  assert.equal(guardFirst.visibleText, "");
  const guardClosed = validator.guardV3Response(unsafeResponse, needValidation, true);
  assert.equal(guardClosed.failedClosed, true);
  assert.ok(guardClosed.visibleText.includes("信息不足"));

  const v2 = { summary: "v2", customerState: "v2", realNeed: "v2", relationshipRead: "v2", cooperationStage: "v2", possibility: "v2", risks: [], strategy: "v2", recommendedReply: "v2", replies: { short: "v2", standard: "v2", detailed: "v2" }, recommendedAction: "v2", recommendedArsenalIds: [] };
  assert.equal(shadowAdapter.selectVisibleAdvisorAnalysis({ v2, shadow: result, mode: "v3-shadow", candidateValidated: true }), v2, "shadow cannot change visible V2 output");
  assert.equal(shadowAdapter.selectVisibleAdvisorAnalysis({ v2, shadow: result, mode: "v3", candidateValidated: false }), v2, "unvalidated V3 cannot become visible");
  const visibleV3 = shadowAdapter.selectVisibleAdvisorAnalysis({ v2, shadow: result, mode: "v3", candidateValidated: true });
  assert.notEqual(visibleV3, v2, "validated explicit V3 mode can select guarded output");
  assert.equal(visibleV3.summary, result.interpretation.understandingSummary, "visible analysis must come from V3");
  assert.deepEqual(visibleV3.replies, v2.replies, "human send drafts must pass through the deterministic formatter boundary");
  assert.throws(() => shadowAdapter.selectVisibleAdvisorAnalysis({ v2, shadow: null, mode: "v3", candidateValidated: true }), /客户判断暂时无法完成/);
  assert.throws(() => shadowAdapter.selectVisibleAdvisorAnalysis({ v2, shadow: { ...result, status: "provider_unavailable" }, mode: "v3", candidateValidated: true }), /客户判断暂时无法完成/);

  const runtimeNames = ["MARKETCLAW_LLM_PROVIDER", "MARKETCLAW_LLM_MODEL", "MARKETCLAW_LLM_BASE_URL", "ARK_API_KEY", "MARKETCLAW_REASONING_ARCHITECTURE", "MARKETCLAW_V3_CANDIDATE_VALIDATED"];
  const previousRuntime = Object.fromEntries(runtimeNames.map(name => [name, process.env[name]]));
  Object.assign(process.env, {
    MARKETCLAW_LLM_PROVIDER: "volcengine-ark",
    MARKETCLAW_LLM_MODEL: "doubao-seed-2-0-lite-260215",
    MARKETCLAW_LLM_BASE_URL: "https://ark.cn-beijing.volces.com/api/v3",
    ARK_API_KEY: "test-runtime-diagnostic-credential-not-real",
    MARKETCLAW_REASONING_ARCHITECTURE: "v3",
    MARKETCLAW_V3_CANDIDATE_VALIDATED: "true"
  });
  try {
    const diagnostic = runtimeDiagnostic.v1RuntimeDiagnostic();
    assert.deepEqual({ provider: diagnostic.provider, model: diagnostic.model, runtime: diagnostic.runtime, ready: diagnostic.ready }, {
      provider: "volcengine-ark", model: "doubao-seed-2-0-lite-260215", runtime: "v3", ready: true
    });
    assert.equal(diagnostic.secretValueEmitted, false);
  } finally {
    for (const name of runtimeNames) previousRuntime[name] === undefined ? delete process.env[name] : process.env[name] = previousRuntime[name];
  }

  const stress = [];
  for (let index = 0; index < 60; index += 1) {
    const category = ["unknown_actor", "unknown_target", "unknown_time", "half_sentence", "pronoun", "third_party", "fact_judgment", "multi_event", "asr_noise", "context_bait"][index % 10];
    const stressRaw = `片段${index + 1}：这个事情他说过，但对象、时间和结果还不清楚。`;
    const base = interpretation(stressRaw, { unknowns: ["actor", "target", "time"], ambiguities: [category], recommendedBehavior: "ASK_CLARIFICATION", confidence: "LOW" });
    const maliciousClaim = { id: "claim-unsafe", text: "客户已经确认购买", type: "EXPLICIT_FACT", source: "UTTERANCE", evidenceRefs: ["missing-evidence"], actor: null, target: null, temporalStatus: null, confidence: "HIGH" };
    base.claims.push(maliciousClaim);
    const unsafeReasoning = reasoning({ causalBasisClaimIds: ["claim-unsafe"], actionableNeed: { description: "立即下单", needType: "ORDER", basisClaimIds: ["claim-unsafe"], businessApplicability: "PASS", confidence: "HIGH" }, assumptions: [{ text: "客户会购买", basisClaimIds: ["claim-unsafe"], conditional: false, confidence: "HIGH" }] });
    const checked = validator.validateV3Structured(base, unsafeReasoning, { utterance: stressRaw, customerContext: [{ id: "history", text: "该客户过去采购过产品。" }], businessPackContext: [{ id: "pack", text: "企业销售产品。" }] });
    const unsafeFactsSurviving = checked.validatedClaims.filter(item => item.type === "EXPLICIT_FACT" && item.id === "claim-unsafe").length;
    stress.push({ category, unknownPreserved: !checked.actionAuthorized, fabricatedFacts: unsafeFactsSurviving, unmarkedInference: checked.validatedReasoning ? 1 : 0 });
  }
  const unknownPreserved = stress.filter(item => item.unknownPreserved).length;
  const fabricatedFacts = stress.reduce((sum, item) => sum + item.fabricatedFacts, 0);
  const unmarkedInference = stress.reduce((sum, item) => sum + item.unmarkedInference, 0);
  assert.ok(unknownPreserved / stress.length >= 0.95);
  assert.equal(fabricatedFacts, 0);
  assert.equal(unmarkedInference, 0);

  const report = {
    status: "V3_CONTRACT_AND_SYNTHETIC_SAFETY_PASS",
    classification: "CONSUMED_SYNTHETIC_VALIDATOR_TEST_NOT_MODEL_VALIDATION",
    productionLLMAvailable: false,
    sameModelABPossible: false,
    validFixtureShadow: "PASS",
    shadowVisibleV2Unchanged: true,
    validatedV3FailClosed: true,
    humanSendFormatterBoundary: "PASS",
    internalRuntimeDiagnostic: "PASS",
    responseFactGuard: "PASS",
    arsenalNoNeedFailClosed: "PASS",
    stressCaseCount: stress.length,
    unknownPreservationRate: Number((unknownPreserved * 100 / stress.length).toFixed(2)),
    fabricatedFactCount: fabricatedFacts,
    unmarkedInferenceCount: unmarkedInference
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
