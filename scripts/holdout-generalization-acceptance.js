const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});

const customer = {
  id: "anonymous-customer",
  name: "匿名客户",
  contact: "",
  enterprise: "",
  stage: "new",
  coreNeed: "",
  obstacle: "",
  stakeholderRead: "",
  lastCommunication: "",
  risk: "",
  opportunity: "",
  nextAction: "",
  nextFollowUpAt: ""
};

const assets = [
  { id: "delivery", title: "稳定交付保障说明.pdf", category: "交付保障", description: "备料、排产、发货和异常沟通节点", script: "核对交期和交付" },
  { id: "urgent", title: "急单排期确认清单.docx", category: "交付保障", description: "核对现货、生产安排、物流时间和目标交期", script: "急单先核条件" },
  { id: "price", title: "自备料与供料整单成本对比表.xlsx", category: "价格解释", description: "比较材料成本、损耗和进度衔接", script: "核对成本" },
  { id: "color", title: "批次品质与色差控制说明.pdf", category: "品质证明", description: "色差、颜色和批次一致性", script: "核对样板" },
  { id: "sample", title: "样品与首批订单复核表.xlsx", category: "成交工具", description: "颜色确认、批次要求和复核结果", script: "人工复核" }
];

function analyze(message) {
  const signals = store.detectSalesSignals(message);
  const ids = store.rankArsenalForSignals(assets, signals, "general");
  return store.analyzeCommunication(customer, message, ids, [], undefined, "sales");
}

const semanticCases = [
  ["这次体验太糟糕了", "negative_feedback"],
  ["这回处理得很好", "positive_feedback"],
  ["这个问题多久可以解决", "resolution_timeline_question"],
  ["这到底是什么意思？", "ambiguous_reference_question"],
  ["项目为什么会延期", "delay_cause_question"],
  ["这种橡木有什么优点", "material_knowledge_question"],
  ["红橡和白蜡木怎么选", "material_knowledge_question"],
  ["配料这个词是什么意思", "material_knowledge_question"],
  ["你们可以做哪些服务", "enterprise_profile_question"],
  ["你们有哪些产品", "enterprise_profile_question"],
  ["凭什么选择你们", "enterprise_profile_question"],
  ["你们答应的为什么没做到", "commitment_concern"]
];

for (const [message, intent] of semanticCases) {
  const analysis = analyze(message);
  assert.ok(analysis.detectedIntents.includes(intent), `${message} should detect ${intent}`);
  assert.equal(analysis.semanticSignals.genericFallbackTriggered, false, `${message} should not use generic fallback`);
  assert.equal(analysis.recommendedArsenalIds.includes("price"), false, `${message} should not recommend price material`);
}

const positive = analyze("这次做得挺好");
assert.ok(positive.detectedIntents.includes("positive_feedback"));
assert.equal(positive.detectedIntents.includes("negative_feedback"), false);
assert.match(positive.replies.standard, /谢谢|正面|认可/);
assert.doesNotMatch(positive.replies.standard, /风险|投诉|不满意/);

const negative = analyze("真的很差");
assert.ok(negative.detectedIntents.includes("negative_feedback"));
assert.match(negative.replies.standard, /不满意/);
assert.match(negative.replies.standard, /质量、服务、交期、价格/);
assert.equal(negative.recommendedArsenalIds.length, 0);

const delayed = analyze("这次为什么会拖延");
assert.ok(delayed.detectedIntents.includes("delay_cause_question"));
assert.match(delayed.replies.detailed, /不能.*归到|不能先归责|尚未核实/);
assert.equal(delayed.recommendedArsenalIds.length, 0);

const commitment = analyze("你们光说不做");
assert.ok(commitment.detectedIntents.includes("commitment_concern"));
assert.match(commitment.replies.standard, /具体承诺|适用条件|履行状态/);
assert.doesNotMatch(commitment.replies.standard, /确实违约|我们之前承诺过|已经安排/);

const oak = analyze("橡木有什么优势");
assert.match(oak.replies.standard, /宽泛|不同树种|一般知识/);
assert.doesNotMatch(oak.replies.standard, /库存|现货|价格为|我们的橡木/);

const comparison = analyze("白蜡木与红橡怎么比较");
assert.match(comparison.replies.standard, /白蜡木|红橡/);
assert.match(comparison.replies.standard, /一般材料认知|具体树种|等级/);

const historicalQuality = analyze("我现在主要担心品质稳定性，之前用别家的材料出现过色差");
assert.equal(historicalQuality.primaryIntent, "quality_concern");
assert.equal(historicalQuality.semanticSignals.materialKnowledgeQuestion, false);

const definition = analyze("精配料是什么意思");
assert.match(definition.replies.standard, /正式产品定义|不能.*下定义|正式资料/);

for (const message of ["你们能提供哪些服务", "为什么考虑你们", "你们的产品有哪些"]) {
  const analysis = analyze(message);
  assert.ok(analysis.detectedIntents.includes("enterprise_profile_question"));
  assert.match(analysis.replies.standard, /正式资料|不能凭营销语言|资料不足/);
  assert.doesNotMatch(analysis.replies.standard, /行业第一|自有工厂|全国领先|独家/);
  assert.equal(analysis.recommendedArsenalIds.length, 0);
}

const delivery = analyze("什么时候可以交货");
assert.ok(delivery.detectedIntents.includes("delivery_question"));
assert.equal(delivery.detectedIntents.includes("resolution_timeline_question"), false);
assert.deepEqual(delivery.recommendedArsenalIds.sort(), ["delivery", "urgent"]);
assert.doesNotMatch(JSON.stringify(delivery.replies), /\b\d{1,3}\s*天|固定周期/);

const standardDelivery = analyze("你们通常交货周期多久？");
assert.equal(standardDelivery.semanticSignals.standardDeliveryCycleQuestion, true);
assert.ok(standardDelivery.detectedIntents.includes("delivery_question"));
assert.deepEqual(standardDelivery.recommendedArsenalIds, ["delivery"]);
assert.match(standardDelivery.replies.standard, /企业通常|某一订单|正式交付标准/);
assert.doesNotMatch(standardDelivery.replies.standard, /\d+\s*天/);

const color = analyze("为什么色差这么明显");
assert.ok(color.detectedIntents.includes("color_consistency"));
assert.deepEqual(color.recommendedArsenalIds.sort(), ["color", "sample"]);

for (const message of ["服务不错", "我们从未承诺固定交期", "木材什么时候交货", "客户还没确认"]) {
  const signals = store.detectSalesSignals(message);
  if (message === "服务不错") assert.equal(signals.negativeFeedback, false);
  if (message === "我们从未承诺固定交期") assert.equal(signals.commitmentConcern, false);
  if (message === "木材什么时候交货") {
    assert.equal(signals.deliveryIntent, true);
    assert.equal(signals.materialKnowledgeQuestion, false);
  }
}

for (const message of ["太差了", "什么时候能好", "到底是什么", "和你们合作真糟心", "你们这次做的不错", "橡木哪里好", "精配料是什么？", "你们能做什么", "为什么要选你们", "你们有什么产品", "到底是怎么回事", "为什么会耽误", "白蜡木和红橡什么区别", "你们就是说的好听", "为什么不兑现讲的"]) {
  const analysis = analyze(message);
  assert.equal(analysis.semanticSignals.genericFallbackTriggered, false, `${message} should have a bounded semantic path`);
  assert.equal(analysis.recommendedArsenalIds.length, 0, `${message} should not force an unrelated asset`);
  assert.doesNotMatch(JSON.stringify(analysis), /anonymous-customer|bp-sales-sample|LOCAL TEST-ONLY/);
}

console.log(JSON.stringify({
  status: "PASS",
  semanticClusters: semanticCases.length,
  adjacentCounterexamples: 5,
  historicalColorAndDeliveryChecks: true,
  forcedIrrelevantAssets: 0,
  externalMessageSent: false
}));
