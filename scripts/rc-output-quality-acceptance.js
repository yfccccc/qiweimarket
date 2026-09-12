const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} }
});
const guard = loadTypescriptModule(path.join(root, "lib", "internal-metadata-guard.ts"));

const customer = {
  id: "rc-quality-customer",
  name: "内部验收客户",
  contact: "李经理 / 品质与采购负责人",
  enterprise: "",
  stage: "risk_or_stalled",
  coreNeed: "确认品质稳定、批次色差可控并获得稳定交付",
  obstacle: "此前供应商出现过色差和交付不稳定",
  stakeholderRead: "品质负责人关注批次一致性",
  lastCommunication: "",
  risk: "缺少可核对的品质证明将影响推进",
  opportunity: "",
  nextAction: "",
  nextFollowUpAt: ""
};
const salesAssets = [
  { id: "sales-mat-quality-consistency", title: "批次品质与色差控制说明.pdf", category: "品质", description: "批次色差控制与人工复核", script: "核对颜色标准、样板和批次记录" },
  { id: "sales-mat-sample-check", title: "样品与首批订单复核表.xlsx", category: "样品复核", description: "样品、首批订单和问题批次复核", script: "记录照片、批次号和复核结论" },
  { id: "sales-mat-price-supply", title: "自备料与供料整单成本对比表.xlsx", category: "价格", description: "成本比较", script: "核对同口径成本" }
];
const forbiddenReasoning = /\b(?:actor|object|reference|Need|Intent|Arsenal|metadata)\b|AI分析|内部推理/i;

function assertSafeVisibleOutput(analysis, label) {
  const fields = [
    analysis.recommendedReply,
    analysis.replies.short,
    analysis.replies.standard,
    analysis.replies.detailed,
    analysis.recommendedAction,
    ...Object.values(analysis.recommendedArsenalReasons || {})
  ];
  for (const field of fields) {
    assert.equal(forbiddenReasoning.test(field), false, `${label} leaked internal reasoning: ${field}`);
    assert.deepEqual(guard.internalMetadataLeaks(field), [], `${label} failed visible-output boundary: ${field}`);
  }
}

const internalResult = "actor=客户，object=批次问题，reference=上批柜门，Need=NONE，Arsenal=[]";
const humanDraft = guard.formatHumanSendDraft(internalResult, "确认客户明确事实和待核实事项");
assert.equal(forbiddenReasoning.test(humanDraft), false);
assert.deepEqual(guard.internalMetadataLeaks(humanDraft), []);

const scenarioAInput = "我们是一家整木工厂，最近几个批次白蜡木柜门已经出现色差和轻微开裂，客户担心后续稳定性。你们能不能保证以后不再出问题？下一步怎么处理，需要我提供什么资料？";
const scenarioASignals = store.analyzeSalesSignals(scenarioAInput);
assert.deepEqual(scenarioASignals.signals.confirmedCustomerFacts.sort(), ["COLOR_DIFFERENCE_OCCURRED", "CRACKING_OCCURRED"]);
const scenarioAArsenal = store.rankArsenalForSignals(salesAssets, scenarioASignals.signals, "next_step", "sales");
assert.ok(scenarioAArsenal.includes("sales-mat-quality-consistency"));
assert.ok(scenarioAArsenal.includes("sales-mat-sample-check"));
const scenarioA = store.analyzeCommunication(customer, scenarioAInput, scenarioAArsenal, [], scenarioASignals, "sales");
assert.match(scenarioA.possibility, /已经发生/);
assert.doesNotMatch(scenarioA.possibility, /并未陈述已经发生开裂|没有说开裂已经发生/);
assert.match(scenarioA.replies.standard, /已经出现.*色差.*轻微开裂|已经出现.*轻微开裂.*色差/);
assertSafeVisibleOutput(scenarioA, "scenario A");

const scenarioBInput = "好的，下午我把问题照片和批次号发给你。";
const scenarioBSignals = store.analyzeSalesSignals(scenarioBInput);
assert.deepEqual(scenarioBSignals.signals.customerCommitments, ["提供问题照片", "提供批次号"]);
const scenarioBRetrievalSignals = store.combineSalesSignalsForRetrieval(scenarioBSignals.signals, scenarioASignals.signals);
const scenarioBArsenal = store.rankArsenalForSignals(salesAssets, scenarioBRetrievalSignals, "next_step", "sales");
assert.ok(scenarioBArsenal.includes("sales-mat-quality-consistency"));
assert.ok(scenarioBArsenal.includes("sales-mat-sample-check"));
const scenarioB = store.analyzeCommunication(customer, scenarioBInput, scenarioBArsenal, [], scenarioBSignals, "sales");
assert.match(scenarioB.recommendedAction, /等待客户.*照片.*批次号.*收到后.*继续判断/);
assert.match(scenarioB.replies.standard, /资料收到后.*核对.*批次/);
assertSafeVisibleOutput(scenarioB, "scenario B");

const scenarioCInput = "我们是华东区域的门店渠道，想谈区域经销合作。首期计划覆盖8家门店，先试销三个月；希望了解产品范围、稳定供货能力和合作政策，老板下周可以开会。请判断合作意图，并建议下一步怎么推进。";
const scenarioCSignals = store.analyzeSalesSignals(scenarioCInput);
assert.equal(scenarioCSignals.signals.commercialIntent, "distribution_cooperation");
assert.ok(scenarioCSignals.intents.includes("distribution_cooperation"));
const scenarioC = store.analyzeCommunication({ ...customer, stage: "new", coreNeed: "", lastCommunication: "" }, scenarioCInput, [], [], scenarioCSignals, "sales");
assert.match(scenarioC.replies.standard, /经销合作/);
assert.match(scenarioC.recommendedAction, /合作区域.*门店范围.*试销目标.*产品范围.*供货能力.*合作政策/);
assertSafeVisibleOutput(scenarioC, "scenario C");

const compactDistributionInput = "某区域老板有8家门店，希望合作";
const compactDistributionSignals = store.analyzeSalesSignals(compactDistributionInput);
assert.equal(compactDistributionSignals.signals.commercialIntent, "distribution_cooperation");
const compactDistribution = store.analyzeCommunication({ ...customer, stage: "new", coreNeed: "", lastCommunication: "" }, compactDistributionInput, [], [], compactDistributionSignals, "sales");
assert.match(compactDistribution.replies.standard, /经销合作/);
assert.match(compactDistribution.replies.standard, /区域.*门店/);
assert.match(compactDistribution.replies.standard, /[？?]/);
assertSafeVisibleOutput(compactDistribution, "compact distribution");

const humanExperienceScenarios = [
  {
    name: "price objection",
    input: "客户说我们价格比别人高，怎么回复？",
    signal: "priceObjection",
    value: /整单成本|材料损耗/,
    next: /规格.*数量/,
    question: true
  },
  {
    name: "hesitation",
    input: "我再考虑一下，过几天再说。",
    signal: "deferralIntent",
    value: /保留|不用重新梳理/,
    next: /价格、方案还是时间|主要.*权衡/
  },
  {
    name: "delay",
    input: "方案先放着，我最近忙，下个月再联系。",
    signal: "deferralIntent",
    value: /保留|不用重新梳理/,
    next: /下个月再联系/
  },
  {
    name: "discount",
    input: "再便宜10%今天就定。",
    signal: "discountRequest",
    value: /可执行|口头让价后无法执行/,
    next: /报价范围.*确认给我|确认给我.*报价范围/
  }
];
for (const testCase of humanExperienceScenarios) {
  const signalAnalysis = store.analyzeSalesSignals(testCase.input);
  assert.equal(signalAnalysis.signals[testCase.signal], true, `${testCase.name} signal missing`);
  const analysis = store.analyzeCommunication(customer, testCase.input, [], [], signalAnalysis, "sales");
  for (const reply of Object.values(analysis.replies)) {
    assert.match(reply, testCase.value, `${testCase.name} missing value explanation`);
    assert.match(reply, testCase.next, `${testCase.name} missing next action`);
    if (testCase.question) assert.match(reply, /[？?]/, `${testCase.name} missing key question`);
  }
  assertSafeVisibleOutput(analysis, testCase.name);
}

assert.equal(store.analyzeSalesSignals("请按普通询价给我报个价").signals.commercialIntent, "ordinary_inquiry");
assert.equal(store.analyzeSalesSignals("我们想谈长期采购合作和稳定供货").signals.commercialIntent, "procurement_cooperation");
assert.equal(store.analyzeSalesSignals("双方希望建立长期战略合作关系").signals.commercialIntent, "strategic_cooperation");

console.log(JSON.stringify({
  status: "RC_OUTPUT_QUALITY_FIX_PASS",
  responseFormatter: "PASS",
  internalReasoningLeakCount: 0,
  scenarioA: { confirmedFacts: scenarioASignals.signals.confirmedCustomerFacts, arsenal: scenarioAArsenal },
  scenarioB: { customerCommitments: scenarioBSignals.signals.customerCommitments, action: scenarioB.recommendedAction, arsenal: scenarioBArsenal },
  scenarioC: { commercialIntent: scenarioCSignals.signals.commercialIntent, action: scenarioC.recommendedAction },
  humanExperienceScenarios: humanExperienceScenarios.map(item => item.name),
  commercialIntentClasses: ["ordinary_inquiry", "procurement_cooperation", "distribution_cooperation", "strategic_cooperation"]
}, null, 2));
