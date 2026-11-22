const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { loadTypescriptModule } = require("./typescript-module-loader");

const load = file => loadTypescriptModule(path.join(__dirname, "..", file));
const { customerStageFilter, customerStageLabel, effectiveCustomerStage } = load("lib/customer-stage.ts");

test("stable stage codes and verified old names use the current tenant label", () => {
  const a = { id: "stage-a", value: "whole_wood_discovery", label: "本企业需求核对", enabled: true };
  const b = { ...a, id: "stage-b", label: "另一企业需求阶段" };
  const disabled = { ...a, enabled: false };
  assert.equal(effectiveCustomerStage(null, "需求洞察", [a]), a);
  assert.equal(effectiveCustomerStage(null, "了解需求", [a]), a);
  assert.equal(effectiveCustomerStage(null, b.value, [b]), b);
  assert.equal(effectiveCustomerStage(disabled, b.value, [a]), null);
  assert.equal(effectiveCustomerStage(null, "ambiguous-history", [b]), null);
  assert.equal(customerStageLabel(null, "ambiguous-history"), "阶段待核对（ambiguous-history）");
  const filter = customerStageFilter(a.id, [a]);
  assert.equal(filter.OR[0].currentStageId, a.id);
  assert.equal(filter.OR[1].currentStageId, null);
  assert.ok(filter.OR[1].stage.in.includes("需求洞察"));
  assert.deepEqual(customerStageFilter("ambiguous-history", [b]), { currentStageId: null, stage: "ambiguous-history" });
});

test("approved ordinary knowledge remains tenant-scoped and superseded stage policy cannot reach reply retrieval", async t => {
  const { retrieveKnowledgeSources } = load("lib/knowledge/knowledge-mvp.ts");
  const question = "如何核对样品色差？";
  const fixture = [
    { id: "old", name: "[yuanpei.customer.stage-method] 原配精材｜客户七阶段现行配置", contentHash: "1".repeat(64), type: "text",
      normalizedText: "核对样品色差和核对样品流程应以需求洞察阶段为准。", enterpriseId: "a", lifecycle: "imported" },
    { id: "approved", name: "合成样品核对规范", contentHash: "2".repeat(64), type: "text",
      normalizedText: "核对样品色差需按同批样品与基准样品对照。", enterpriseId: "a", lifecycle: "imported" },
    { id: "different-tenant", name: "另一企业样品规则", contentHash: "3".repeat(64), type: "text",
      normalizedText: "核对样品色差时需要记录颜色区间。", enterpriseId: "b", lifecycle: "imported" }
  ];
  const store = { knowledgeSource: { findMany: async ({ where }) => fixture.filter(row => row.enterpriseId === where.enterpriseId && row.lifecycle === where.lifecycle) } };
  const oldFlag = process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED;
  t.after(() => { if (oldFlag === undefined) delete process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED; else process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED = oldFlag; });
  process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED = "true";
  assert.deepEqual((await retrieveKnowledgeSources(store, "a", question)).map(row => row.sourceId), ["approved"]);
  assert.deepEqual((await retrieveKnowledgeSources(store, "b", question)).map(row => row.sourceId), ["different-tenant"]);
});

test("ordered enterprise stage context is sent to the structured model as internal context", async () => {
  const { prepareFastSalesContract, runFastSalesRuntime } = load("lib/ai/fast-sales-runtime.ts");
  const stageContext = { current: "whole_wood_discovery", stages: [
    { code: "whole_wood_connect", name: "建立本企业联系" },
    { code: "whole_wood_discovery", name: "核对本企业需求" }
  ] };
  const prepared = prepareFastSalesContract({ facts: [], communication: "可以看样品吗？", intent: "sample_request",
    nextAction: "核对样品规格", replies: { short: "", standard: "", detailed: "" }, stageContext });
  let received;
  const provider = { providerName: "synthetic", modelId: "synthetic", capabilities: () => ({ structuredOutput: true }),
    invokeStructured: async request => { received = request.input; return { status: "provider_unavailable" }; } };
  await runFastSalesRuntime({ prepared, businessPackId: "synthetic", customerId: "synthetic", provider });
  assert.deepEqual(received?.enterprise_stage_context, stageContext);
  assert.deepEqual(received?.approved_facts, []);
});
