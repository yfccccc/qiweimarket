const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const adapterPath = path.join(root, "lib", "ai", "dify-adapter.ts");
const battleStorePath = path.join(root, "lib", "battle-store.ts");
const adapterSource = fs.readFileSync(adapterPath, "utf8");
const battleStoreSource = fs.readFileSync(battleStorePath, "utf8");

function loadTypeScriptModule(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    }
  }).outputText;
  const mod = new Module(filePath, module);
  mod.filename = filePath;
  mod.paths = Module._nodeModulePaths(path.dirname(filePath));
  mod._compile(output, filePath);
  return mod.exports;
}

const adapter = loadTypeScriptModule(adapterPath);

let networkAttempted = false;
global.fetch = async () => {
  networkAttempted = true;
  throw new Error("network must not be called by Dify Phase 2 disabled entrypoint");
};

const customer = {
  id: "lead-001",
  name: "Demo Customer",
  contact: "Demo",
  enterprise: "MarketClaw Local",
  stage: "new",
  coreNeed: "CNAS process",
  obstacle: "unclear timeline",
  stakeholderRead: "owner evaluating",
  lastCommunication: "Need CNAS process",
  risk: "do not promise timeline",
  opportunity: "send checklist",
  nextAction: "confirm scope",
  nextFollowUpAt: ""
};

const localAnalysis = {
  summary: "Need CNAS process",
  customerState: "new / CNAS process",
  realNeed: "CNAS process",
  relationshipRead: "owner evaluating",
  cooperationStage: "new",
  possibility: "early evaluation",
  risks: ["do not promise timeline"],
  strategy: "confirm scope",
  recommendedReply: "standard local reply",
  replies: {
    short: "short local reply",
    standard: "standard local reply",
    detailed: "detailed local reply"
  },
  recommendedAction: "confirm scope",
  recommendedArsenalIds: ["mat-001", "mat-002"]
};

function entrypointInput(overrides = {}) {
  return {
    traceId: "trace-phase2-001",
    enterpriseId: "enterprise-local",
    businessPackId: "bp-cnas-sample",
    operatorId: "marketclaw-core",
    customer,
    communication: "Need CNAS process",
    allowedDatasetIds: ["business-pack:bp-cnas-sample"],
    allowedMaterialExternalIds: ["mat-001", "mat-002"],
    localAnalysis,
    ...overrides
  };
}

function validSuccessResponse(overrides = {}) {
  return {
    status: "success",
    citations: [{ datasetId: "business-pack:bp-cnas-sample", documentId: "doc-001", chunkId: "chunk-001", title: "CNAS process", score: 0.9 }],
    recommendedMaterials: [{ materialExternalId: "mat-001", title: "CNAS checklist", reason: "matches process question", citationIds: ["chunk-001"] }],
    analysis: { risks: ["do not promise timeline"], suggestedActions: ["confirm scope"] },
    replyVariants: { short: "short adapter reply", standard: "standard adapter reply", deep: "deep adapter reply" },
    usage: { latencyMs: 1, tokens: 20 },
    warnings: [],
    ...overrides
  };
}

(async () => {
  assert.equal(adapter.DIFY_ADAPTER_ENABLED, false, "Dify adapter remains disabled by default");

  const defaultResult = await adapter.runDifyAdvisorEntrypoint(entrypointInput());
  assert.deepEqual(defaultResult.analysis, localAnalysis, "default path must preserve local analysis");
  assert.equal(defaultResult.adapterStatus, "disabled", "default path should choose disabled adapter");
  assert.equal(defaultResult.fallbackUsed, true, "disabled adapter should use safe fallback");
  assert.equal(defaultResult.adapterResponseAccepted, false, "disabled adapter result must not be treated as business output");

  const explicitlyEnabledWithoutProvider = await adapter.runDifyAdvisorEntrypoint(entrypointInput({ config: { enabled: true } }));
  assert.deepEqual(explicitlyEnabledWithoutProvider.analysis, localAnalysis, "enabled-without-provider path must preserve local analysis");
  assert.equal(explicitlyEnabledWithoutProvider.adapterStatus, "provider_unavailable", "enabled-without-provider should fail closed");

  let capturedRequest = null;
  const disabledRunnerResult = await adapter.runDifyAdvisorEntrypoint(entrypointInput({
    config: {
      runner: async request => {
        capturedRequest = request;
        return adapter.emptyDifyResponse("disabled", ["test disabled"]);
      }
    }
  }));
  assert.equal(disabledRunnerResult.adapterStatus, "disabled");
  assert.deepEqual(capturedRequest.allowedDatasetIds, ["business-pack:bp-cnas-sample"], "allowedDatasetIds must be passed from MarketClaw");
  assert.equal(capturedRequest.task, "advisor_analysis", "entrypoint task must be advisor_analysis");
  assert.equal(Object.prototype.hasOwnProperty.call(capturedRequest, "customerName"), false, "request must not carry customerName");
  assert.equal(Object.prototype.hasOwnProperty.call(capturedRequest, "rawChat"), false, "request must not carry rawChat");

  const successResult = await adapter.runDifyAdvisorEntrypoint(entrypointInput({ config: { runner: async () => validSuccessResponse() } }));
  assert.equal(successResult.adapterStatus, "success", "valid adapter response should be accepted");
  assert.equal(successResult.adapterResponseAccepted, true, "valid adapter response should pass validation");
  assert.deepEqual(successResult.analysis, localAnalysis, "Phase 2 must still preserve current business analysis output");

  const unauthorizedDataset = await adapter.runDifyAdvisorEntrypoint(entrypointInput({
    config: { runner: async () => validSuccessResponse({ citations: [{ datasetId: "foreign-dataset", documentId: "doc", chunkId: "chunk", title: "foreign", score: 0.1 }] }) }
  }));
  assert.equal(unauthorizedDataset.adapterStatus, "schema_invalid", "unknown dataset must be rejected");
  assert.equal(unauthorizedDataset.adapterResponseAccepted, false);
  assert.deepEqual(unauthorizedDataset.analysis, localAnalysis);

  const unauthorizedMaterial = await adapter.runDifyAdvisorEntrypoint(entrypointInput({
    config: { runner: async () => validSuccessResponse({ recommendedMaterials: [{ materialExternalId: "forged-mat", title: "forged", reason: "not allowed", citationIds: [] }] }) }
  }));
  assert.equal(unauthorizedMaterial.adapterStatus, "schema_invalid", "unknown material must be rejected");
  assert.equal(unauthorizedMaterial.adapterResponseAccepted, false);

  const emptyMaterialAllowlist = await adapter.runDifyAdvisorEntrypoint(entrypointInput({
    allowedMaterialExternalIds: [],
    config: { runner: async () => validSuccessResponse() }
  }));
  assert.equal(emptyMaterialAllowlist.adapterStatus, "schema_invalid", "empty material allowlist must fail closed when a material is returned");

  const mixedMaterialIds = await adapter.runDifyAdvisorEntrypoint(entrypointInput({
    config: { runner: async () => validSuccessResponse({ recommendedMaterials: [{ materialExternalId: "mat-001", title: "ok", reason: "allowed", citationIds: [] }, { materialExternalId: "forged-mat", title: "bad", reason: "blocked", citationIds: [] }] }) }
  }));
  assert.equal(mixedMaterialIds.adapterStatus, "schema_invalid", "mixed valid and invalid material ids must reject the whole response");

  const thrown = await adapter.runDifyAdvisorEntrypoint(entrypointInput({ config: { runner: async () => { throw new Error("boom"); } } }));
  assert.equal(thrown.adapterStatus, "fallback_provider", "adapter exceptions should enter fallback");
  assert.deepEqual(thrown.analysis, localAnalysis);

  assert.equal(networkAttempted, false, "Phase 2 disabled entrypoint must not call network");
  assert.equal(/fetch\s*\(|XMLHttpRequest|axios|https\.request|http\.request/.test(adapterSource), false, "adapter source must not contain network implementation");
  assert.equal(/DIFY_API_KEY|NEXT_PUBLIC_.*DIFY|https?:\/\//.test(adapterSource), false, "adapter source must not contain Dify key or endpoint");
  assert.equal(/from\s+["']@\/lib\/prisma["']|prisma\.|new PrismaClient/.test(adapterSource), false, "adapter source must not access Prisma");
  assert.equal(battleStoreSource.includes("runDifyAdvisorEntrypoint"), true, "server-side analyzeCustomer entrypoint must be wired");
  assert.equal(battleStoreSource.includes("allowedMaterialExternalIds: arsenal.map(item => item.id)"), true, "authorized material ids must come from MarketClaw arsenal scope");
  assert.equal(battleStoreSource.includes("allowedDatasetIds: [`business-pack:${businessPackId}`]"), true, "authorized dataset ids must be passed by MarketClaw");
  console.log("difyAdapterPhase2=PASS");
})().catch(error => {
  console.error(error);
  process.exit(1);
});
