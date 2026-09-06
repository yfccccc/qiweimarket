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
assert.doesNotMatch(consoleSource, /当前入口没有可信 customerId|当前 BusinessPack|跟进记录的 arsenalIds/, "sales console must not explain errors or records with internal identifiers");
assert.ok(consoleSource.includes("粘贴客户原话"), "first screen must explain value and the starting action");
assert.ok(consoleSource.includes("开始分析"), "primary generation action must use business language");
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
assert.ok(consoleSource.includes("先回到智能回复，基于客户本轮原话生成判断；人工确认后再确定下一步。"), "empty customer context must use a safe Sandbox next step");

const namedAnalysis = store.analyzeCommunication({ ...baseCustomer, id: "safe-customer", name: "安全客户", contact: "周经理 / 采购负责人" }, message, [], [], undefined, "sales");
for (const reply of Object.values(namedAnalysis.replies)) assert.equal(reply.startsWith("周经理，"), true, "grounded salutation must be preserved");

const roleOnlyAnalysis = store.analyzeCommunication({ ...baseCustomer, id: "role-only", name: "无称呼客户", contact: "采购负责人" }, message, [], [], undefined, "sales");
for (const reply of Object.values(roleOnlyAnalysis.replies)) assert.equal(reply.startsWith("采购负责人"), false, "role-only fallback must not become a salutation");

const occurredQualityAnalysis = store.analyzeCommunication(
  { ...baseCustomer, id: "quality-customer", name: "品质客户", contact: "李经理 / 采购负责人" },
  "连续多个批次的白蜡木柜门已经出现色差和轻微开裂，影响实际交付。",
  [], [], undefined, "sales"
);
for (const [mode, reply] of Object.entries(occurredQualityAnalysis.replies)) {
  assert.doesNotMatch(reply, /客户|该客户|对方/, `${mode} quality reply must address the recipient directly`);
  assert.doesNotMatch(reply, /今天|明天|下午前|24小时内|尽快/, `${mode} quality reply must not invent a time commitment`);
  assert.doesNotMatch(reply, /确认哪些批次需要暂停使用|哪些可以继续交付|承担责任|负责赔付|保证赔偿|确定处理结果/, `${mode} quality reply must not decide an operational outcome before verification`);
}
assert.match(occurredQualityAnalysis.replies.detailed, /您担心后续稳定性/);
assert.match(occurredQualityAnalysis.replies.detailed, /再和您商量是否需要暂停使用以及后续如何处理/);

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

const unsupportedTimeAnalysis = guard.sanitizeAdvisorVisibleOutput({
  summary: "连续几个批次出现色差和轻微开裂，请核对原因和处理建议。",
  recommendedAction: "确认批次和现场照片",
  replies: {
    short: "李经理，收到，我今天先核对。",
    standard: "李经理，请把批次和照片发我，明天下午前给您明确的原因判断、处理方案和后续预防办法。",
    detailed: "李经理，请补充现场资料，我会在24小时内给您第一版原因判断和处理方案，直到问题有清楚结论。"
  },
  risks: [], recommendedArsenalIds: [], recommendedArsenalReasons: {}
});
for (const [mode, reply] of Object.entries(unsupportedTimeAnalysis.replies)) {
  assert.doesNotMatch(reply, /今天|明天|下午前|24小时内|尽快/, `${mode} reply must not invent a time commitment`);
  assert.doesNotMatch(reply, /给您第一版原因判断和处理方案|直到问题有清楚结论/, `${mode} reply must not promise an unverified result`);
}
const groundedTimeAnalysis = guard.sanitizeAdvisorVisibleOutput({
  summary: "请明天下午前回复是否可以安排。",
  recommendedAction: "核对安排",
  replies: {
    short: "收到，我会核对，明天下午前回复您。",
    standard: "收到您的时间要求，我会核对安排，明天下午前回复您。",
    detailed: "收到，您希望明天下午前得到回复。我会先核对现有安排，再按您提出的时间反馈。"
  },
  risks: [], recommendedArsenalIds: [], recommendedArsenalReasons: {}
});
for (const reply of Object.values(groundedTimeAnalysis.replies)) assert.match(reply, /明天下午前/, "an explicitly stated time may be referenced exactly");
const narrowedTime = guard.sanitizeCustomerReplyCommitments("收到，我会明天下午前回复您。", "请明天回复我。");
assert.doesNotMatch(narrowedTime, /明天下午前/, "a reply must not expand a stated day into an unsupported afternoon deadline");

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
  unsupportedTimePromiseRegressionResult: "PASS",
  directCustomerPerspectiveRegressionResult: "PASS",
  unsupportedOperationalCommitmentRegressionResult: "PASS",
  factualGroundingRegressionResult: "PASS",
  fabricatedCustomerFactCount: 0,
  externalMessageSent: false
}, null, 2));
