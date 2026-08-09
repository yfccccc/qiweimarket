const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");

function loadTypeScriptModule(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  const mod = new Module(filePath, module);
  mod.filename = filePath;
  mod.paths = Module._nodeModulePaths(path.dirname(filePath));
  mod._compile(output, filePath);
  return mod.exports;
}

const adapter = loadTypeScriptModule(path.join(root, "lib", "ai", "dify-adapter.ts"));
const httpRunner = loadTypeScriptModule(path.join(root, "lib", "ai", "dify-http-runner.ts"));
let transportCalls = 0;
let captured;

const validResponse = {
  status: "success",
  citations: [{ datasetId: "business-pack:bp-cnas-sample", documentId: "doc-1", chunkId: "chunk-1", title: "CNAS", score: 0.9 }],
  recommendedMaterials: [{ materialExternalId: "cnas-process-map", title: "CNAS process map", reason: "Relevant", citationIds: ["chunk-1"] }],
  analysis: { customerIntent: "understand process", stage: "discovery", risks: ["scope unknown"], suggestedActions: ["confirm scope"], followupSummary: "confirm scope" },
  replyVariants: { short: "short", standard: "standard", deep: "deep" },
  usage: { latencyMs: 1, tokens: 20 },
  warnings: []
};

function request(overrides = {}) {
  return {
    traceId: "trace-phase6", enterpriseId: "enterprise-local", businessPackId: "bp-cnas-sample", operatorId: "operator-local",
    task: "advisor_analysis", locale: "zh-CN", allowedDatasetIds: ["business-pack:bp-cnas-sample"],
    conversationSummary: "synthetic customer asks for CNAS process", recentMessagesRedacted: [],
    customerSnapshotRedacted: { stage: "discovery", need: "CNAS process", blockers: ["scope unknown"] },
    customerId: "lead-synthetic", outputSchemaVersion: adapter.DIFY_OUTPUT_SCHEMA_VERSION, ...overrides
  };
}

function context(overrides = {}) {
  return {
    requestId: "request-phase6", traceId: "trace-phase6", tenantReference: "enterprise-local", timeoutMs: 100,
    configurationVersion: "phase6-mock", allowedDatasetIds: ["business-pack:bp-cnas-sample"],
    allowedMaterialExternalIds: ["cnas-process-map"], ...overrides
  };
}

function config(overrides = {}) {
  return {
    enabled: true, baseUrl: "http://127.0.0.1:39999", apiKey: "phase6-test-key", workflowIdentifier: "cnas-advisor",
    configurationVersion: "phase6-mock", transport: async (url, init) => {
      transportCalls += 1; captured = { url, init };
      return { ok: true, status: 200, json: async () => ({ task_id: "task-1", workflow_run_id: "run-1", data: { status: "succeeded", outputs: { marketclaw_response: validResponse } } }) };
    }, ...overrides
  };
}

(async () => {
  assert.equal(adapter.DIFY_ADAPTER_ENABLED, false, "provider remains disabled by default");

  const disabled = await adapter.executeProviderRunner(new httpRunner.DifyHttpRunner(), request(), context());
  assert.equal(disabled.status, "disabled");
  assert.equal(transportCalls, 0, "disabled runner must not call transport");

  const missingTransport = await adapter.executeProviderRunner(new httpRunner.DifyHttpRunner({ enabled: true }), request(), context());
  assert.equal(missingTransport.status, "configuration_error");
  assert.equal(missingTransport.safeErrorCode, "PROVIDER_NOT_CONFIGURED");
  assert.equal(transportCalls, 0, "incomplete config must fail before network");

  const success = await adapter.executeProviderRunner(new httpRunner.DifyHttpRunner(config()), request(), context());
  assert.equal(success.status, "success");
  assert.deepEqual(success.referencedDatasetIds, ["business-pack:bp-cnas-sample"]);
  assert.deepEqual(success.referencedMaterialExternalIds, ["cnas-process-map"]);
  assert.equal(transportCalls, 1);
  assert.equal(captured.url, "http://127.0.0.1:39999/v1/workflows/run");
  const sent = JSON.parse(captured.init.body);
  assert.equal(sent.response_mode, "blocking");
  assert.equal(sent.inputs.workflow_identifier, "cnas-advisor");
  assert.equal(JSON.stringify(sent).includes("lead-synthetic"), false, "database customer id must not be sent");
  assert.equal(JSON.stringify(sent).includes("enterprise-local"), false, "raw tenant id must not be sent");
  assert.equal(JSON.stringify(success.telemetry).includes("phase6-test-key"), false, "key must not enter telemetry");

  const unauthorized = { ...validResponse, recommendedMaterials: [{ materialExternalId: "foreign-material", title: "bad", reason: "bad", citationIds: [] }] };
  const scoped = await adapter.executeProviderRunner(new httpRunner.DifyHttpRunner(config({ transport: async () => ({ ok: true, status: 200, json: async () => ({ data: { status: "succeeded", outputs: { marketclaw_response: unauthorized } } }) }) })), request(), context());
  assert.equal(scoped.status, "scope_violation", "provider cannot expand material scope");

  const rateLimited = await adapter.executeProviderRunner(new httpRunner.DifyHttpRunner(config({ transport: async () => ({ ok: false, status: 429, json: async () => ({}) }) })), request(), context());
  assert.equal(rateLimited.status, "rate_limited");

  const malformed = await adapter.executeProviderRunner(new httpRunner.DifyHttpRunner(config({ transport: async () => ({ ok: true, status: 200, json: async () => ({ data: { status: "succeeded", outputs: {} } }) }) })), request(), context());
  assert.equal(malformed.status, "invalid_response");

  const sensitive = await adapter.executeProviderRunner(new httpRunner.DifyHttpRunner(config()), request({ conversationSummary: "call 13800138000" }), context());
  assert.equal(sensitive.status, "invalid_response");
  assert.equal(transportCalls, 1, "sensitive input must be rejected before transport");

  const delayed = new httpRunner.DifyHttpRunner(config({ transport: async (_url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    setTimeout(() => resolve({ ok: true, status: 200, json: async () => ({}) }), 100);
  }) }));
  const timeout = await adapter.executeProviderRunner(delayed, request(), context({ timeoutMs: 5 }));
  assert.equal(timeout.status, "timeout");

  const defaultEntrypoint = await adapter.runDifyAdvisorEntrypoint({
    traceId: "trace", enterpriseId: "enterprise-local", businessPackId: "bp-cnas-sample", operatorId: "operator-local",
    customer: { id: "lead-001", name: "Synthetic", contact: "Synthetic", enterprise: "Local", stage: "discovery", coreNeed: "CNAS", obstacle: "scope", stakeholderRead: "unknown", lastCommunication: "synthetic", risk: "scope", opportunity: "clarify", nextAction: "clarify", nextFollowUpAt: "" },
    communication: "synthetic CNAS question", allowedDatasetIds: ["business-pack:bp-cnas-sample"], allowedMaterialExternalIds: ["cnas-process-map"],
    localAnalysis: { summary: "local", customerState: "discovery", realNeed: "CNAS", relationshipRead: "unknown", cooperationStage: "discovery", possibility: "unknown", risks: ["scope"], strategy: "clarify", recommendedReply: "local reply", replies: { short: "short", standard: "standard", detailed: "detailed" }, recommendedAction: "clarify", recommendedArsenalIds: ["cnas-process-map"] }
  });
  assert.equal(defaultEntrypoint.adapterStatus, "disabled");
  assert.equal(defaultEntrypoint.fallbackUsed, true);
  assert.equal(defaultEntrypoint.analysis.recommendedReply, "local reply");

  console.log("difyAdapterPhase6=PASS");
  console.log("providerDefaultDisabled=true");
  console.log("realExternalNetworkCalled=false");
  console.log("businessPackScopeRevalidated=true");
})().catch(error => { console.error(error); process.exit(1); });
