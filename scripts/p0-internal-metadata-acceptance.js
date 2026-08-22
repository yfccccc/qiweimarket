const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const prismaStub = {};
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: prismaStub },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const guard = loadTypescriptModule(path.join(root, "lib", "internal-metadata-guard.ts"));
const consoleSource = fs.readFileSync(path.join(root, "components", "battle-console.tsx"), "utf8");
const storeSource = fs.readFileSync(path.join(root, "lib", "battle-store.ts"), "utf8");

assert.doesNotMatch(consoleSource, /<span>{customer\?\.id}<\/span>/, "customer workbench must not render an internal customer id as visible identity copy");
assert.doesNotMatch(consoleSource, /CNAS销售助手|automaticSendEnabled=false/, "sales console must use business language instead of legacy or technical labels");
assert.doesNotMatch(consoleSource, /<small>{item\.createdAt} \/ {item\.operator}<\/small>/, "action records must not expose raw operator identifiers or timestamps");
assert.doesNotMatch(consoleSource, /当前入口没有可信 customerId|当前 BusinessPack|作战记录的 arsenalIds/, "sales console must not explain errors or records with internal identifiers");
assert.ok(consoleSource.includes("粘贴客户原话，即可得到可直接发微信的回复"), "first screen must explain value and the starting action");
assert.ok(consoleSource.includes("生成客户判断和推荐回复"), "primary generation action must use business language");
assert.doesNotMatch(storeSource, /enterprise:\s*"本地验收企业"/, "customer state must not fabricate a local acceptance enterprise");

const message = "你们这个价格比我现在拿货的贵不少，差这么多我肯定不好做。";
const forbidden = ["ANONYMOUS", "LOCAL TEST-ONLY", "canary-c1", "bp-sales-sample", "deep_following"];
const baseCustomer = {
  id: "canary-c1",
  name: "Canary C1 [LOCAL TEST-ONLY]",
  contact: "ANONYMOUS / LOCAL TEST-ONLY",
  enterprise: "本地验收企业",
  stage: "new",
  coreNeed: "",
  obstacle: "",
  stakeholderRead: "",
  lastCommunication: "",
  risk: "",
  opportunity: "LOCAL TEST-ONLY CANARY TEMPORARY FIXTURE",
  nextAction: "",
  nextFollowUpAt: ""
};

function assertNoMetadata(text, label) {
  for (const marker of forbidden) assert.equal(text.includes(marker), false, `${label} leaked ${marker}`);
}

const canaryAnalysis = store.analyzeCommunication(baseCustomer, message, ["sales-mat-price-supply"], [], undefined, "sales");
for (const [mode, reply] of Object.entries(canaryAnalysis.replies)) assertNoMetadata(reply, `${mode} reply`);
assert.match(canaryAnalysis.replies.standard, /^(?:关于价格|理解您|我理解您|您觉得)/, "reply without a safe salutation must open naturally");
assert.equal(canaryAnalysis.customerState, "当前处于初步了解阶段；暂无已确认的历史核心需求。", "empty customer history must not be presented as an existing record");
assert.equal(canaryAnalysis.relationshipRead, "暂无已确认的关系判断。", "empty relationship history must remain explicitly unknown");
assert.equal(canaryAnalysis.risks[0], "暂无已确认的历史风险。", "empty risk history must remain explicitly unknown");
assert.equal(canaryAnalysis.customerState.includes("new"), false, "customer state must not expose the lifecycle enum");
assert.equal(canaryAnalysis.recommendedAction.includes("自备料"), false, "price-only objection must not invent a self-supply comparison");
assert.equal(canaryAnalysis.recommendedAction.includes("目标交期"), false, "price-only objection must not invent a delivery requirement");
for (const reply of Object.values(canaryAnalysis.replies)) {
  assert.equal(reply.includes("自备料/供料"), false, "price-only reply must not invent a self-supply comparison");
  assert.equal(reply.includes("目标交期"), false, "price-only reply must not invent a delivery requirement");
}
const priceOnlyRecommendations = store.rankArsenalForSignals([
  { id: "price", title: "整单成本对比表", category: "价格", description: "报价成本比较", script: "核对同口径成本" },
  { id: "delivery", title: "急单排期确认清单", category: "交付", description: "排期与目标交期", script: "核对生产物流" },
  { id: "quality", title: "批次品质与色差控制说明", category: "品质", description: "色差和批次", script: "品质复核" }
], canaryAnalysis.semanticSignals, "objection");
assert.deepEqual(priceOnlyRecommendations, ["price"], "price-only scenario must not pad recommendations with unrelated delivery or quality assets");
assert.match(consoleSource, /if \(!source\.trim\(\)\) return \[\];/, "empty customer context must not recommend Arsenal materials");
assert.ok(consoleSource.includes("先回到参谋部，基于客户本轮原话生成判断；人工确认后再确定下一步。"), "empty customer context must use a safe Sandbox next step");

const namedAnalysis = store.analyzeCommunication({ ...baseCustomer, id: "safe-customer", name: "安全客户", contact: "周经理 / 采购负责人" }, message, [], [], undefined, "sales");
for (const reply of Object.values(namedAnalysis.replies)) assert.equal(reply.startsWith("周经理，"), true, "grounded salutation must be preserved");

const roleOnlyAnalysis = store.analyzeCommunication({ ...baseCustomer, id: "role-only", name: "无称呼客户", contact: "采购负责人" }, message, [], [], undefined, "sales");
for (const reply of Object.values(roleOnlyAnalysis.replies)) assert.equal(reply.startsWith("采购负责人"), false, "role-only fallback must not become a salutation");

const arsenalReasons = store.buildGroundedArsenalReasons([{ id: "sales-mat-price-supply", title: "成本对比", category: "价格", description: "", script: "" }], canaryAnalysis.semanticSignals);
for (const reason of Object.values(arsenalReasons)) assertNoMetadata(reason, "Arsenal reason");

for (const unsafe of ["ANONYMOUS", "LOCAL TEST-ONLY", "canary-c1", "bp-sales-sample", "deep_following"]) {
  assert.throws(() => guard.assertCustomerFacingContent(`回复 ${unsafe}`, { customerId: "canary-c1", businessPackId: "bp-sales-sample" }, "Action Log final reply"), /Internal metadata boundary violation/);
}
guard.assertCustomerFacingContent(namedAnalysis.replies.standard, { customerId: "safe-customer", businessPackId: "bp-sales-sample" }, "Action Log final reply");

const internalReasoningResult = "未明确的 actor、object、reference 继续保持未知。当前 Need=NONE，不生成 Arsenal 推荐。";
assert.throws(() => guard.assertCustomerFacingContent(internalReasoningResult, {}, "raw internal reasoning"), /Internal metadata boundary violation/);
const formattedDraft = guard.formatHumanSendDraft(internalReasoningResult, "确认客户明确事实和待核实事项");
for (const marker of ["actor", "object", "reference", "Need", "Arsenal"]) {
  assert.equal(new RegExp(`\\b${marker}\\b`, "i").test(formattedDraft), false, `formatted draft leaked ${marker}`);
}
assert.deepEqual(guard.internalMetadataLeaks(formattedDraft), [], "formatted draft must contain zero internal metadata leaks");
guard.assertCustomerFacingContent(formattedDraft, {}, "formatted human send draft");

const historicalReasoningReply = "这段输入属于说话方的内部业务事实、实践、政策或判断：客户担心后续稳定性；下一步需要补充资料。";
const historicalFormattedDraft = guard.formatHumanSendDraft(historicalReasoningReply, "确认客户明确事实和待核实事项");
assert.equal(historicalFormattedDraft.includes("这段输入属于"), false, "historical internal reasoning prose must not remain visible");
assert.equal(historicalFormattedDraft.includes("说话方的内部业务"), false, "historical internal reasoning prose must not remain visible");
guard.assertCustomerFacingContent(historicalFormattedDraft, {}, "historical formatted human send draft");

const factualCases = [
  "我担心品质不稳定。",
  "我担心有色差。",
  "之前那批颜色差得比较大，我现在有点担心。",
  "质量靠谱吗？",
  "再看看吧。",
  "老板还没定。"
];
for (const input of factualCases) {
  const analysis = store.analyzeCommunication({ ...baseCustomer, id: "factual-customer", name: "事实回归客户", contact: "" }, input, [], [], undefined, "sales");
  for (const reply of Object.values(analysis.replies)) assertNoMetadata(reply, `factual grounding reply: ${input}`);
}

console.log(JSON.stringify({
  status: "PASS",
  leakedSourceField: "Customer.contact",
  shortReplyLeakResult: "PASS",
  standardReplyLeakResult: "PASS",
  detailedReplyLeakResult: "PASS",
  safeSalutationResult: "PASS",
  noSalutationFallbackResult: "PASS",
  arsenalLeakResult: "PASS",
  actionLogLeakResult: "PASS",
  historicalActionLogDisplayResult: "PASS",
  responseFormatterResult: "PASS",
  factualGroundingRegressionResult: "PASS",
  fabricatedCustomerFactCount: 0,
  externalMessageSent: false
}, null, 2));
