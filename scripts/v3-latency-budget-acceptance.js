const assert = require("node:assert/strict");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const contracts = loadTypescriptModule(path.join(root, "lib", "ai", "reasoning-v3-contracts.ts"));
const runtime = loadTypescriptModule(path.join(root, "lib", "ai", "reasoning-v3-runtime.ts"));
const schemaVersion = contracts.REASONING_V3_SCHEMA_VERSION;

const communication = "你们这个价格比别人高不少，怎么能让我相信值这个价？";
const context = {
  utterance: communication,
  customerContext: [
    { id: "customer-stage", text: "持续推进" },
    { id: "customer-core-need", text: "比较两套方案的整单成本" },
    { id: "customer-obstacle", text: "对当前价格敏感" },
    { id: "customer-stakeholder-read", text: "采购负责人牵头" },
    { id: "customer-last-communication", text: "客户正在比较报价" },
    { id: "customer-risk", text: "未经核实不得承诺价格" },
    { id: "customer-opportunity", text: "同口径说明价值后可继续推进" },
    { id: "customer-next-action", text: "收集规格、数量和用料方式" }
  ],
  businessPackContext: [{ id: "bp-sales-sample", text: "MarketClaw 销售验收包" }]
};

const interpretation = {
  schemaVersion,
  understandingSummary: "客户明确提出价格异议，并要求说明价值。",
  evidence: [{ id: "ev-1", source: "UTTERANCE", sourceId: "utterance", text: communication, start: 0, end: communication.length }],
  claims: [{ id: "claim-1", text: communication, type: "EXPLICIT_FACT", source: "UTTERANCE", evidenceRefs: ["ev-1"], actor: null, target: null, temporalStatus: null, confidence: "HIGH" }],
  unknowns: [], ambiguities: [], actors: [{ id: "actor-1", label: "客户", role: "SPEAKER", evidenceRefs: ["ev-1"], confidence: "HIGH" }],
  targets: [], temporalContext: [], businessMeaning: "需要先回应异议，再说明整单价值并收集同口径信息。",
  possibleNeeds: [{ description: "核对价格与价值差异", basisClaimIds: ["claim-1"], status: "EXPLICIT", confidence: "HIGH" }],
  recommendedBehavior: "ANSWER", confidence: "HIGH"
};

const reasoning = {
  schemaVersion,
  primarySignal: "客户正在比较价格与价值。",
  businessImplication: "需要说明整单价值，并收集同口径资料。",
  causalBasisClaimIds: ["claim-1"], risk: "不能在口径未知时承诺优惠。", opportunity: "用整单成本说明差异。",
  decisionPoint: "是否具备同口径报价信息。", priority: "HIGH", nextBestAction: "收集规格、数量和用料方式。",
  alternativeAction: "信息不足时先澄清比较口径。", noActionReason: "",
  actionableNeed: { description: "核对价格与价值差异", needType: "PRICE_VALUE_REVIEW", basisClaimIds: ["claim-1"], businessApplicability: "PASS", confidence: "HIGH" },
  assumptions: [], confidence: "HIGH"
};

const response = {
  text: "理解您会比较价格。我们先按同一口径核对整单成本；您把规格、数量和对比报价发我，我整理后给您确认。",
  assertions: [{ id: "assert-1", text: "需要按同一口径核对整单成本", kind: "JUDGMENT", claimIds: ["claim-1"] }]
};

class CapturingProvider {
  constructor() {
    this.outputs = [interpretation, reasoning, response];
    this.requests = [];
    this.providerName = "offline-latency-fixture";
    this.modelId = "offline-only";
    this.structuredOutputSupported = true;
    this.toolCallingSupported = false;
  }
  async run(request) {
    this.requests.push(request);
    return { status: "success", output: this.outputs.shift(), usage: { latencyMs: 0 } };
  }
}

function requestMetrics(request) {
  const body = {
    model: "doubao-seed-2-0-lite-260215",
    messages: [
      { role: "system", content: request.systemContract.join("\n") },
      { role: "user", content: JSON.stringify({ operation: request.stage, input: request.input }) }
    ],
    thinking: { type: "disabled" }, temperature: request.temperature, max_tokens: request.maximumOutputTokens, stream: false,
    response_format: { type: "json_schema", json_schema: { name: `marketclaw_${request.stage.toLowerCase()}`, strict: true, schema: request.outputSchema } }
  };
  return {
    stage: request.stage,
    requestBytes: Buffer.byteLength(JSON.stringify(body), "utf8"),
    inputBytes: Buffer.byteLength(JSON.stringify(request.input), "utf8"),
    schemaBytes: Buffer.byteLength(JSON.stringify(request.outputSchema), "utf8"),
    systemContractBytes: Buffer.byteLength(request.systemContract.join("\n"), "utf8"),
    maximumOutputTokens: request.maximumOutputTokens
  };
}

async function main() {
  const provider = new CapturingProvider();
  const startedAt = performance.now();
  const result = await runtime.runV3Shadow({ context, provider, allowedMaterialIds: [] });
  const localPipelineMs = Number((performance.now() - startedAt).toFixed(3));
  assert.equal(result.status, "success");
  assert.equal(runtime.V3_PROVIDER_RETRY_COUNT, 0);
  assert.deepEqual(provider.requests.map(item => item.stage), ["HOLISTIC_INTERPRETATION", "BUSINESS_REASONING", "RESPONSE_GENERATION"]);
  const stages = provider.requests.map(requestMetrics);
  assert.ok(stages.every(item => item.requestBytes < 20_000), "representative V3 requests must stay well below the transport byte ceiling");
  assert.equal(JSON.stringify(provider.requests).includes("sales-mat-"), false, "Arsenal content or metadata must not be injected into model prompts");
  console.log(JSON.stringify({
    status: "V3_LATENCY_BUDGET_ACCEPTANCE_PASS",
    classification: "OFFLINE_REQUEST_SHAPE_AND_LOCAL_OVERHEAD_NOT_PROVIDER_LATENCY",
    providerCallCount: provider.requests.length,
    optionalRegenerationCallCount: 1,
    retryCount: runtime.V3_PROVIDER_RETRY_COUNT,
    callsSequential: true,
    deepThinkingDisabled: true,
    representativeContextItems: context.customerContext.length + context.businessPackContext.length,
    arsenalContentInjected: false,
    stages,
    localPipelineMs,
    realProviderCalled: false
  }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
