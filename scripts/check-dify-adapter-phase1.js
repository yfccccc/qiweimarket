const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const adapterPath = path.join(root, "lib", "ai", "dify-adapter.ts");
const adapterSource = fs.readFileSync(adapterPath, "utf8");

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
const allowedDatasetIds = ["dataset-cnas"];
const allowedMaterialExternalIds = ["mat-001", "mat-002"];

function validRequest(overrides = {}) {
  return {
    traceId: "trace-phase1-001",
    enterpriseId: "enterprise-local",
    businessPackId: "bp-cnas-sample",
    operatorId: "user-local",
    task: "material_retrieval",
    locale: "zh-CN",
    allowedDatasetIds: ["dataset-cnas"],
    conversationSummary: "客户关心CNAS申请流程，已脱敏。",
    recentMessagesRedacted: [{ role: "customer", content: "想了解申请流程", occurredAt: "2026-08-04T00:00:00.000Z" }],
    customerSnapshotRedacted: { stage: "new", intent: "了解流程", need: "CNAS申请" },
    customerId: "customer-internal-reference",
    outputSchemaVersion: adapter.DIFY_OUTPUT_SCHEMA_VERSION,
    ...overrides
  };
}

function validResponse(overrides = {}) {
  return {
    status: "success",
    citations: [{ datasetId: "dataset-cnas", documentId: "doc-001", chunkId: "chunk-001", title: "CNAS流程说明", score: 0.91 }],
    recommendedMaterials: [{ materialExternalId: "mat-001", title: "CNAS流程说明", reason: "匹配客户流程问题", citationIds: ["chunk-001"] }],
    analysis: { customerIntent: "了解流程", stage: "new", risks: ["不要承诺固定周期"], suggestedActions: ["先确认申请范围"], followupSummary: "客户处于初步了解阶段" },
    replyVariants: { short: "可以先看流程清单。", standard: "我先把流程和准备资料发您，方便判断下一步。", deep: "建议先确认申请范围、人员设备和资料基础，再判断周期与推进计划。" },
    usage: { latencyMs: 12, tokens: 120 },
    warnings: [],
    ...overrides
  };
}

let networkAttempted = false;
global.fetch = async () => {
  networkAttempted = true;
  throw new Error("network must not be called by disabled Dify adapter");
};

assert.equal(adapter.DIFY_ADAPTER_ENABLED, false, "Dify must be disabled by default");
assert.equal(adapter.validateDifyAdapterRequest(validRequest()).ok, true, "valid request should pass");
assert.equal(adapter.validateDifyAdapterRequest(validRequest({ enterpriseId: "" })).ok, false, "missing enterpriseId should fail");
assert.equal(adapter.validateDifyAdapterRequest(validRequest({ businessPackId: "" })).ok, false, "missing businessPackId should fail");
assert.equal(adapter.validateDifyAdapterRequest(validRequest({ task: "freeform_task" })).ok, false, "invalid task should fail");
assert.equal(adapter.validateDifyAdapterRequest(validRequest({ allowedDatasetIds: [] })).ok, false, "empty allowedDatasetIds should fail");
assert.equal(adapter.validateDifyAdapterRequest(validRequest({ customerName: "张三" })).ok, false, "customerName must not be allowed");
assert.equal(adapter.validateDifyAdapterRequest(validRequest({ phone: "13800000000" })).ok, false, "phone must not be allowed");
assert.equal(adapter.validateDifyAdapterRequest(validRequest({ rawChat: "完整聊天全文" })).ok, false, "rawChat must not be allowed");

assert.equal(adapter.validateDifyAdapterResponse(validResponse(), allowedDatasetIds, allowedMaterialExternalIds).ok, true, "valid response should pass");
assert.equal(adapter.validateDifyAdapterResponse("{not json}", allowedDatasetIds, allowedMaterialExternalIds).ok, false, "non-object response should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ replyVariants: { short: "", standard: "standard", deep: "deep" } }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "empty reply should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ replyVariants: { short: { text: "object" }, standard: "standard", deep: "deep" } }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "object draft should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ citations: [{ datasetId: "foreign-dataset", documentId: "doc", chunkId: "chunk", title: "foreign material", score: 0.5 }] }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "unauthorized dataset should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ recommendedMaterials: [{ materialExternalId: "foreign-mat", title: "forged material", reason: "unauthorized", citationIds: [] }] }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "unknown materialExternalId should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse(), allowedDatasetIds, []).ok, false, "empty material allowlist must fail closed when materials are returned");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ recommendedMaterials: [{ materialExternalId: "", title: "empty id material", reason: "invalid", citationIds: [] }] }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "empty materialExternalId should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ recommendedMaterials: [{ materialExternalId: "   ", title: "blank id material", reason: "invalid", citationIds: [] }] }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "blank materialExternalId should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ recommendedMaterials: [{ materialExternalId: 123, title: "wrong type material", reason: "invalid", citationIds: [] }] }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "non-string materialExternalId should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ recommendedMaterials: [{ materialExternalId: "mat-001", title: "authorized material", reason: "allowed", citationIds: [] }, { materialExternalId: "mat-forged", title: "forged material", reason: "unauthorized", citationIds: [] }] }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "mixed valid and invalid material ids should fail");
assert.equal(adapter.validateDifyAdapterResponse(validResponse({ recommendedMaterials: [{ materialExternalId: "mat-001-extra", title: "prefix forged material", reason: "must not fuzzy match", citationIds: [] }] }), allowedDatasetIds, allowedMaterialExternalIds).ok, false, "prefix or fuzzy material id match should fail");

assert.equal(/from\s+["']@\/lib\/prisma["']|from\s+["']\.\.\/prisma["']|prisma\./.test(adapterSource), false, "Dify adapter must not access Prisma");
assert.equal(/fetch\s*\(|XMLHttpRequest|axios|https\.request|http\.request/.test(adapterSource), false, "Phase 1 adapter must not contain network calls");
assert.equal(/NEXT_PUBLIC_.*DIFY|DIFY_API_KEY/.test(adapterSource), false, "Dify secrets must not be public or used in Phase 1");

(async () => {
  const response = await adapter.runDisabledDifyAdapter(validRequest());
  assert.equal(response.status, "disabled", "disabled adapter must return disabled");
  assert.equal(response.recommendedMaterials.length, 0, "disabled adapter must not fake material recommendations");
  assert.equal(response.replyVariants.standard, "", "disabled adapter must not fake reply content");
  assert.equal(networkAttempted, false, "disabled adapter must not attempt network");
  console.log("difyAdapterPhase1=PASS");
})().catch(error => {
  console.error(error);
  process.exit(1);
});
