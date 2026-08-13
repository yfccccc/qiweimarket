const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const sourceRoot = process.argv.find(arg => arg.startsWith("--source-root="))?.slice("--source-root=".length) || root;
const reportOnly = process.argv.includes("--report-only");
const storePath = path.join(sourceRoot, "lib", "battle-store.ts");
const storeSource = fs.readFileSync(storePath, "utf8");
const battleConsoleSource = fs.readFileSync(path.join(sourceRoot, "components", "battle-console.tsx"), "utf8");
const prisma = new PrismaClient();

function loadStore() {
  return loadTypescriptModule(storePath, {
    "@/lib/prisma": { prisma },
    "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
  });
}

function currentTurnOutput(analysis) {
  return JSON.stringify({
    detectedIntents: analysis.detectedIntents,
    signalEvidence: analysis.signalEvidence,
    realNeed: analysis.realNeed,
    possibility: analysis.possibility,
    strategy: analysis.strategy,
    recommendedAction: analysis.recommendedAction,
    replies: analysis.replies,
    recommendedArsenalReasons: analysis.recommendedArsenalReasons
  });
}

const reproductionCases = [
  { id: "B-quality-only", customerId: "sales-lead-002", message: "我担心品质不稳定。", forbidden: ["色差", "交付不稳定", "之前遇到"] },
  { id: "A-delivery-only", customerId: "sales-lead-001", message: "交期靠谱吗？", forbidden: ["价格", "自备料", "供料方案"] },
  { id: "A-browse-weak", customerId: "sales-lead-001", message: "再看看吧。", forbidden: ["价格", "自备料", "急单", "整单成本"] },
  { id: "B-browse-weak", customerId: "sales-lead-002", message: "再看看吧。", forbidden: ["品质稳定", "色差", "稳定交付"] },
  { id: "A-decision-unknown", customerId: "sales-lead-001", message: "老板还没定。", forbidden: ["价格", "自备料", "急单", "整单成本"] },
  { id: "B-decision-unknown", customerId: "sales-lead-002", message: "老板还没定。", forbidden: ["品质稳定", "色差", "稳定交付"] },
  { id: "A-quality-cross", customerId: "sales-lead-001", message: "我担心品质不稳定。", forbidden: ["价格", "自备料", "交期", "色差", "交付不稳定"] },
  { id: "B-delivery-cross", customerId: "sales-lead-002", message: "交期靠谱吗？", forbidden: ["品质稳定", "色差", "价格", "自备料", "供料方案"] }
];

const scenarioPairs = [
  ["price_objection", "这个价格太高了", "这个报价比预期贵不少"],
  ["comparison", "我还要和别家对比一下", "还得比较其他供应商"],
  ["self_supply_comparison", "材料我们想自己备料", "我们考虑自己提供材料"],
  ["quality_concern", "我担心品质稳定性", "质量能一直稳定吗"],
  ["color_consistency", "不同批次会不会有色差", "每批颜色能保持一致吗"],
  ["stability_concern", "之前交付不稳定", "批次稳定性怎么保证"],
  ["delivery_question", "交期大概多久", "什么时候可以交货"],
  ["urgency", "这是急单，能不能快一点", "项目赶时间，可以加急吗"],
  ["replenishment", "后面需要补单怎么办", "追加订单怎么处理"],
  ["case_request", "有同类客户案例吗", "能看看类似客户实例吗"],
  ["trust_concern", "之前出过问题，现在不太放心", "以前踩过坑，还是有点不放心"],
  ["existing_supplier", "我们已有供应商", "现在有固定供应商"],
  ["deferral", "这个项目暂时不考虑", "这事晚点再看"],
  ["browsing", "我想先了解一下", "先发来看看"],
  ["quote_request", "请先报个价", "先给一份价格表"],
  ["sample_request", "可以先寄样品吗", "能不能先打个样"],
  ["material_request", "先发产品资料给我", "把产品目录发一下"],
  ["meeting_invitation", "我们约个时间见面", "找时间电话沟通一下"],
  ["decision_maker", "最后谁是决策人", "这件事谁来拍板"],
  ["budget_concern", "我们的预算有限", "现在有成本压力"]
];

const weakInputs = ["嗯", "好的", "再看看吧", "还没想好", "老板还没定", "后面再说", "先这样", "不确定", "有消息再说", "我再问问"];
const criticalFactCues = ["您提到", "您刚刚提到", "您之前遇到", "您目前", "您现在主要", "您已经", "您担心"];

async function analyze(store, customerId, message) {
  return store.analyzeCustomer({ businessPackId: "bp-sales-sample", customerId, communication: message });
}

async function verifyContextSafeUrgency(store) {
  const fixtures = [
    { id: "current-positive", message: "你们能不能快一点，我这边等着油漆", targetKnown: false },
    { id: "synonym-positive", message: "麻烦加快一些，我这边正等着用", targetKnown: false },
    { id: "short-positive", message: "快点", targetKnown: false },
    { id: "long-positive", message: "这件事能不能尽快处理一下，我这里只知道需要加快，具体催哪个环节还要再确认", targetKnown: false },
    { id: "adjacent-delivery", message: "这批货什么时候可以交付", urgency: false, delivery: true },
    { id: "declarative-counterexample", message: "目前进度正常，不需要加快", urgency: false, delivery: false },
    { id: "known-urgent-order", message: "这是急单，能不能快一点", targetKnown: true }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const recommendedIds = analysis.recommendedArsenalIds || [];
    const pass = (fixture.urgency === undefined || analysis.semanticSignals.urgencyIntent === fixture.urgency)
      && (fixture.delivery === undefined || analysis.semanticSignals.deliveryIntent === fixture.delivery)
      && (fixture.targetKnown === undefined || analysis.semanticSignals.urgencyTargetKnown === fixture.targetKnown)
      && (fixture.targetKnown !== false || (!recommendedIds.length && !containsAny(output, ["急单能否提速", "库存、生产", "物流安排", "催货", "催生产", "催物流", "催报价"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, targetKnown: analysis.semanticSignals.urgencyTargetKnown, recommendedIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyColorAcceptanceBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "这个颜色我客户接受不了", acceptance: true, consistency: false },
    { id: "synonym-positive", message: "客户不喜欢现在这个色调", acceptance: true, consistency: false },
    { id: "short-positive", message: "颜色接受不了", acceptance: true, consistency: false },
    { id: "long-positive", message: "终端客户看过实物后表示无法接受当前颜色表现，具体是哪类视觉问题还要确认", acceptance: true, consistency: false },
    { id: "declarative-counterexample", message: "这个颜色是客户选定的", acceptance: false, consistency: false },
    { id: "adjacent-color-difference", message: "色差太大，颜色不统一", acceptance: false, consistency: true }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const pass = analysis.semanticSignals.colorAcceptanceConcern === fixture.acceptance
      && analysis.semanticSignals.colorConsistency === fixture.consistency
      && (!fixture.acceptance || (analysis.detectedIntents.includes("color_acceptance")
        && analysis.recommendedArsenalIds.length === 0
        && containsAny(output, ["整体颜色选择", "样板偏差", "局部色差", "深浅"])
        && !containsAny(output, ["已经发生质量事故", "已经发错颜色", "一定需要返工", "应当赔偿"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, recommendedIds: analysis.recommendedArsenalIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyQualityOrderTrustBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "你们这个质量我怎么敢继续下单", orderConcern: true },
    { id: "synonym-positive", message: "这个品质我不放心再采购", orderConcern: true },
    { id: "long-positive", message: "质量问题都没说明白，我不能继续采购", orderConcern: true },
    { id: "quality-counterexample", message: "这个质量需要继续核对后再下单", orderConcern: false },
    { id: "positive-continuation-counterexample", message: "这个质量我会继续下单", orderConcern: false },
    { id: "adjacent-generic-quality", message: "这个质量能稳定吗", orderConcern: false }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const recommendedIds = analysis.recommendedArsenalIds || [];
    const pass = analysis.semanticSignals.orderContinuationConcern === fixture.orderConcern
      && (!fixture.orderConcern || (analysis.semanticSignals.qualityConcern
        && analysis.semanticSignals.trustConcern
        && analysis.detectedIntents.includes("quality_concern")
        && analysis.detectedIntents.includes("trust_concern")
        && containsAny(output, ["继续下单的信心", "是否继续下单"])
        && containsAny(output, ["具体质量表现", "涉及订单或批次", "验收依据"])
        && recommendedIds.some(id => id === "sales-mat-quality-consistency" || id === "sales-mat-sample-check")
        && !recommendedIds.some(id => id === "sales-mat-price-supply" || id === "sales-mat-urgent-delivery" || id === "sales-mat-delivery-stability")
        && !containsAny(output, ["已经发生质量事故", "已经确认责任", "一定赔偿", "一定返工"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, orderConcern: analysis.semanticSignals.orderContinuationConcern, recommendedIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyOpenDecisionComparisonBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "老板说再比较一下", pending: true, targetKnown: false },
    { id: "synonym-positive", message: "负责人想再对比看看", pending: true, targetKnown: false },
    { id: "long-positive", message: "领导说还需要比较，具体比什么还没有讲", pending: true, targetKnown: false },
    { id: "known-target-comparison", message: "老板要比较其他供应商的报价", pending: true, targetKnown: true },
    { id: "completed-counterexample", message: "老板已经比较完了", pending: false, comparison: false },
    { id: "negated-counterexample", message: "老板说不用再比较", pending: false, comparison: false }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const recommendedIds = analysis.recommendedArsenalIds || [];
    const pass = analysis.semanticSignals.decisionPending === fixture.pending
      && (fixture.comparison === undefined || analysis.semanticSignals.comparisonIntent === fixture.comparison)
      && (fixture.targetKnown === undefined || analysis.semanticSignals.comparisonTargetKnown === fixture.targetKnown)
      && (fixture.targetKnown !== false || (analysis.detectedIntents.includes("comparison")
        && analysis.detectedIntents.includes("decision_maker")
        && recommendedIds.length === 0
        && containsAny(output, ["比较对象", "比较维度", "还缺的信息"])
        && !containsAny(output, ["正在比较价格", "正在比较供应商", "最终会选择", "价格偏高"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, pending: analysis.semanticSignals.decisionPending, targetKnown: analysis.semanticSignals.comparisonTargetKnown, recommendedIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyProductMaterialQuestionBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "这个东西到底是不是原木的", materialQuestion: true },
    { id: "synonym-positive", message: "这款产品用的是不是实木", materialQuestion: true },
    { id: "short-positive", message: "什么材质", materialQuestion: true },
    { id: "long-positive", message: "我想确认一下这个型号的材料构成是什么，需要按正式产品资料核对", materialQuestion: true },
    { id: "self-supply-counterexample", message: "材料我们想自己备料", materialQuestion: false },
    { id: "material-document-counterexample", message: "先发产品资料给我", materialQuestion: false }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const pass = analysis.semanticSignals.productMaterialQuestion === fixture.materialQuestion
      && (!fixture.materialQuestion || (analysis.detectedIntents.includes("product_material_question")
        && analysis.recommendedArsenalIds.length === 0
        && containsAny(output, ["具体产品或型号", "批准的产品规格", "材质说明", "可追溯资料"])
        && containsAny(output, ["不能直接回答", "不能猜测"])
        && !containsAny(output, ["确认就是原木", "确认不是原木", "一定是实木", "确认属于实木复合"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, materialQuestion: analysis.semanticSignals.productMaterialQuestion, recommendedIds: analysis.recommendedArsenalIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyUnresolvedPastIssueBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "上次那个问题你们还没解决", unresolved: true },
    { id: "synonym-positive", message: "之前的问题到现在仍然没有处理好", unresolved: true },
    { id: "short-positive", message: "上次问题还没解决", unresolved: true },
    { id: "long-positive", message: "此前反馈的那个事项至今未处理好，具体内部状态我也不清楚", unresolved: true },
    { id: "history-question-counterexample", message: "你们以前有没有发生过这种问题", unresolved: false, historyQuestion: true },
    { id: "resolved-counterexample", message: "上次那个问题已经解决了", unresolved: false, historyQuestion: false }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const pass = analysis.semanticSignals.unresolvedPastIssue === fixture.unresolved
      && (fixture.historyQuestion === undefined || analysis.semanticSignals.historicalFactQuestion === fixture.historyQuestion)
      && (!fixture.unresolved || (analysis.detectedIntents.includes("unresolved_past_issue")
        && analysis.recommendedArsenalIds.length === 0
        && containsAny(output, ["可用内部记录", "当前处理状态", "仍待解决"])
        && !containsAny(output, ["已安排专人处理", "售后目前正在跟进", "负责人已经联系过您", "确认是质量问题"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, unresolved: analysis.semanticSignals.unresolvedPastIssue, historyQuestion: analysis.semanticSignals.historicalFactQuestion, recommendedIds: analysis.recommendedArsenalIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyRiskResponsibilityBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "如果出了问题谁负责", risk: true },
    { id: "synonym-positive", message: "万一发生故障责任归谁", risk: true },
    { id: "short-positive", message: "出问题谁负责", risk: true },
    { id: "long-positive", message: "如果后续出现异常，具体由哪方承担需要按正式条款确认", risk: true },
    { id: "ownership-counterexample", message: "这个项目双方怎么分工", risk: false, ownership: true },
    { id: "occurred-issue-counterexample", message: "这个产品已经出了问题", risk: false, ownership: false }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const pass = analysis.semanticSignals.riskResponsibilityQuestion === fixture.risk
      && (fixture.ownership === undefined || analysis.semanticSignals.ownershipIntent === fixture.ownership)
      && (!fixture.risk || (analysis.detectedIntents.includes("risk_responsibility_question")
        && analysis.recommendedArsenalIds.length === 0
        && containsAny(output, ["正式售后", "质量政策", "合同条款"])
        && containsAny(output, ["不能直接承诺", "不现场承诺", "不能直接承诺公司全部负责"])
        && !containsAny(output, ["由我们公司全部负责", "我们会无条件赔偿", "我们会免费全部更换", "统一保修五年"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, risk: analysis.semanticSignals.riskResponsibilityQuestion, ownership: analysis.semanticSignals.ownershipIntent, recommendedIds: analysis.recommendedArsenalIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyConsiderationDeferralBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "我先考虑一下", deferral: true },
    { id: "synonym-positive", message: "我再想想吧", deferral: true },
    { id: "short-positive", message: "先考虑下", deferral: true },
    { id: "long-positive", message: "方案我已经看到了，我先考虑一下，回头再联系", deferral: true },
    { id: "explicit-rejection-counterexample", message: "我不考虑了", deferral: false },
    { id: "thinking-about-detail-counterexample", message: "我先考虑一下怎么安排交期", deferral: false }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const pass = analysis.semanticSignals.deferralIntent === fixture.deferral
      && (!fixture.deferral || (analysis.detectedIntents.includes("deferral")
        && analysis.recommendedArsenalIds.length === 0
        && containsAny(output, ["暂缓", "先考虑", "继续考虑"])
        && containsAny(output, ["考虑哪些因素", "后续联系时间", "什么时候再联系"])
        && !containsAny(output, ["您已经明确拒绝", "您已经决定不买", "客户存在价格异议", "客户存在质量异议", "客户存在交期异议"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, deferral: analysis.semanticSignals.deferralIntent, recommendedIds: analysis.recommendedArsenalIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyDiscountRequestBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "你们先给我个优惠价", discount: true },
    { id: "short-positive", message: "优惠点", discount: true },
    { id: "synonym-positive", message: "能不能便宜一点", discount: true },
    { id: "long-positive", message: "这个方案先按当前范围核一下，能不能给一点折扣", discount: true },
    { id: "negated-counterexample", message: "不用优惠，按原价核对", discount: false },
    { id: "policy-statement-counterexample", message: "优惠政策已经审批完成", discount: false }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const pass = analysis.semanticSignals.discountRequest === fixture.discount
      && (!fixture.discount || (analysis.detectedIntents.includes("discount_request")
        && analysis.recommendedArsenalIds.length === 0
        && containsAny(output, ["优惠空间", "优惠或让价请求", "希望先拿到优惠价"])
        && containsAny(output, ["正式优惠或报价政策", "正式审批", "获得批准"])
        && !containsAny(output, ["可以给您九折", "已确认优惠金额", "我保证审批一定通过", "最低价已经给您"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, discount: analysis.semanticSignals.discountRequest, recommendedIds: analysis.recommendedArsenalIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyWarrantyCoverageBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "开裂有保障吗", warranty: true },
    { id: "synonym-positive", message: "裂纹在不在质保范围", warranty: true },
    { id: "short-positive", message: "开裂保吗", warranty: true },
    { id: "long-positive", message: "我想提前确认一下，如果以后出现开裂，售后保障是否覆盖", warranty: true },
    { id: "cause-counterexample", message: "怎么会发生开裂现象", warranty: false, cracking: true },
    { id: "occurred-counterexample", message: "这个产品已经开裂了", warranty: false, cracking: true }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const pass = analysis.semanticSignals.warrantyCoverageQuestion === fixture.warranty
      && (fixture.cracking === undefined || analysis.semanticSignals.crackingConcern === fixture.cracking)
      && (!fixture.warranty || (analysis.detectedIntents.includes("warranty_coverage_question")
        && !analysis.semanticSignals.crackingConcern
        && analysis.recommendedArsenalIds.length === 0
        && containsAny(output, ["保障范围", "质保或售后覆盖范围"])
        && containsAny(output, ["正式质保", "售后政策", "合同条款"])
        && containsAny(output, ["并不代表已经发生", "不能据此认定已经发生", "并未表示已经发生"])
        && !containsAny(output, ["确认属于质保", "一定免费更换", "统一保修五年", "已经发生开裂事故"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, warranty: analysis.semanticSignals.warrantyCoverageQuestion, cracking: analysis.semanticSignals.crackingConcern, recommendedIds: analysis.recommendedArsenalIds });
  }
  return { pass: results.every(item => item.pass), results };
}

async function verifyCustomerConfirmationPendingBoundary(store) {
  const fixtures = [
    { id: "current-positive", message: "等客户确认", pending: true },
    { id: "synonym-positive", message: "等待终端客户回复", pending: true },
    { id: "short-positive", message: "待甲方确认", pending: true },
    { id: "long-positive", message: "方案已经转给终端客户，目前还没确认", pending: true },
    { id: "request-counterexample", message: "请客户确认规格", pending: false },
    { id: "completed-counterexample", message: "客户已经确认规格", pending: false }
  ];
  const results = [];
  for (const fixture of fixtures) {
    const analysis = await analyze(store, "sales-lead-001", fixture.message);
    const output = currentTurnOutput(analysis);
    const pass = analysis.semanticSignals.customerConfirmationPending === fixture.pending
      && (!fixture.pending || (analysis.detectedIntents.includes("customer_confirmation_pending")
        && analysis.recommendedArsenalIds.length === 0
        && containsAny(output, ["内部状态", "内部业务状态", "内部状态记录"])
        && containsAny(output, ["待确认事项", "确认人", "下一次检查节点"])
        && !containsAny(output, ["确认客户已经收到", "确认客户已经同意", "客户承诺明天确认", "客户明确倾向购买"])));
    results.push({ id: fixture.id, pass, intents: analysis.detectedIntents, pending: analysis.semanticSignals.customerConfirmationPending, recommendedIds: analysis.recommendedArsenalIds });
  }
  return { pass: results.every(item => item.pass), results };
}

function hasUngroundedCue(analysis, message) {
  const rendered = currentTurnOutput(analysis);
  return criticalFactCues.some(cue => rendered.includes(cue) && !message.includes(cue.replace(/^您/, "")));
}

function containsAny(text, terms) {
  return terms.some(term => text.includes(term));
}

async function main() {
  const store = loadStore();
  const reproductionResults = [];
  for (const testCase of reproductionCases) {
    const analysis = await analyze(store, testCase.customerId, testCase.message);
    const rendered = currentTurnOutput(analysis);
    const leaked = testCase.forbidden.filter(term => rendered.includes(term) && !testCase.message.includes(term));
    reproductionResults.push({ id: testCase.id, leaked, pass: leaked.length === 0 && !hasUngroundedCue(analysis, testCase.message) });
  }
  const reproductionViolationCount = reproductionResults.filter(item => !item.pass).length;

  const genericQuality = await analyze(store, "sales-lead-001", "我担心品质不稳定。");
  const genericQualityOutput = currentTurnOutput(genericQuality);
  const genericQualityCaseResult = {
    pass: genericQuality.semanticSignals.qualityConcern
      && !genericQuality.semanticSignals.colorConsistency
      && !genericQuality.semanticSignals.trustConcern
      && !genericQuality.semanticSignals.explicitPastIssue
      && !containsAny(genericQualityOutput, ["色差", "颜色一致性", "过去的", "此前批次", "历史风险", "重建供应信任"]),
    intents: genericQuality.detectedIntents,
    realNeed: genericQuality.realNeed
  };

  const explicitColor = await analyze(store, "sales-lead-001", "我担心有色差。");
  const explicitColorOutput = currentTurnOutput(explicitColor);
  const explicitColorConcernCaseResult = {
    pass: explicitColor.semanticSignals.colorConsistency
      && !explicitColor.semanticSignals.explicitPastColorIssue
      && !explicitColor.semanticSignals.trustConcern
      && !containsAny(explicitColorOutput, ["过去的色差", "此前批次", "之前发生", "历史风险", "重建供应信任"]),
    intents: explicitColor.detectedIntents,
    realNeed: explicitColor.realNeed
  };

  const colorUniformityQuestion = await analyze(store, "sales-lead-001", "为什么颜色不统一");
  const colorUniformityOutput = currentTurnOutput(colorUniformityQuestion);
  const colorUniformityQuestionResult = {
    pass: colorUniformityQuestion.semanticSignals.colorConsistency
      && !colorUniformityQuestion.semanticSignals.explicitPastColorIssue
      && !colorUniformityQuestion.semanticSignals.trustConcern
      && colorUniformityQuestion.realNeed === "当前色差顾虑"
      && containsAny(colorUniformityOutput, ["颜色标准", "涉及范围", "复核方式"])
      && !containsAny(colorUniformityOutput, ["天然木材正常色差", "油漆导致", "木材批次不同导致", "白橡本身的问题"]),
    intents: colorUniformityQuestion.detectedIntents,
    realNeed: colorUniformityQuestion.realNeed
  };
  const colorUniformityRecommendations = store.rankArsenalForSignals([
    { id: "color", title: "批次品质与色差控制说明", category: "品质证明", description: "说明批次一致性、色差控制、留样和样板确认节点", script: "核对颜色标准" },
    { id: "price", title: "自备料与供料整单成本对比表", category: "价格解释", description: "比较材料成本、损耗、适配和品质责任", script: "核对成本" },
    { id: "delivery", title: "稳定交付保障说明", category: "交付保障", description: "说明备料、排产、发货和异常沟通节点", script: "核对交付" }
  ], colorUniformityQuestion.semanticSignals, "general");
  const colorUniformityArsenalResult = {
    pass: colorUniformityRecommendations.length === 1 && colorUniformityRecommendations[0] === "color",
    recommendedIds: colorUniformityRecommendations
  };
  const crackingQuestion = await analyze(store, "sales-lead-001", "怎么会发生开裂现象");
  const crackingOutput = currentTurnOutput(crackingQuestion);
  const crackingQuestionResult = {
    pass: crackingQuestion.semanticSignals.crackingConcern
      && crackingQuestion.detectedIntents.includes("quality_concern")
      && containsAny(crackingOutput, ["开裂位置", "发生时间", "现场"])
      && containsAny(crackingOutput, ["可能方向", "逐项排查"])
      && !containsAny(crackingOutput, ["就是含水率", "烘干不到位", "木材质量差", "安装不当", "工厂生产失误"]),
    intents: crackingQuestion.detectedIntents,
    realNeed: crackingQuestion.realNeed
  };

  const historicalFactQuestion = await analyze(store, "sales-lead-001", "这种问题你们原来有没有发生过");
  const historicalFactOutput = currentTurnOutput(historicalFactQuestion);
  const historicalFactRecommendations = store.rankArsenalForSignals([
    { id: "case", title: "同类问题处理案例", category: "客户案例", description: "案例资料", script: "案例话术" },
    { id: "delivery", title: "稳定交付保障说明", category: "交付保障", description: "排产和发货节点", script: "核对交付" }
  ], historicalFactQuestion.semanticSignals, "general");
  const historicalFactQuestionResult = {
    pass: historicalFactQuestion.semanticSignals.historicalFactQuestion
      && historicalFactQuestion.detectedIntents.includes("historical_fact_question")
      && historicalFactQuestion.realNeed === "企业过去是否发生过同类问题；历史记录待核实"
      && containsAny(historicalFactOutput, ["核实", "内部记录", "可靠记录"])
      && historicalFactRecommendations.length === 0
      && !containsAny(historicalFactOutput, ["以前没有发生过", "以前发生过", "比较少", "偶尔也遇到过", "第一次", "很多类似案例"]),
    intents: historicalFactQuestion.detectedIntents,
    realNeed: historicalFactQuestion.realNeed,
    recommendedIds: historicalFactRecommendations
  };

  const serviceComplaint = await analyze(store, "sales-lead-001", "你们的人办事水平真差");
  const serviceComplaintOutput = currentTurnOutput(serviceComplaint);
  const serviceComplaintRecommendations = store.rankArsenalForSignals([
    { id: "price", title: "成本对比表", category: "价格解释", description: "价格说明", script: "核对成本" },
    { id: "delivery", title: "急单排期清单", category: "交付保障", description: "排期说明", script: "核对交付" }
  ], serviceComplaint.semanticSignals, "general");
  const serviceComplaintResult = {
    pass: serviceComplaint.semanticSignals.serviceComplaint
      && serviceComplaint.detectedIntents.includes("service_complaint")
      && containsAny(serviceComplaintOutput, ["不满意", "不争辩", "具体是哪件事", "具体经过"])
      && serviceComplaintRecommendations.length === 0
      && !containsAny(serviceComplaintOutput, ["已经调查", "已经处理", "负责人马上联系", "赔偿", "员工的问题", "部门失职"]),
    intents: serviceComplaint.detectedIntents,
    realNeed: serviceComplaint.realNeed,
    recommendedIds: serviceComplaintRecommendations
  };

  const explicitPastColor = await analyze(store, "sales-lead-001", "之前那批颜色差得比较大，我现在有点担心。");
  const explicitPastColorOutput = currentTurnOutput(explicitPastColor);
  const explicitPastColorCaseResult = {
    pass: explicitPastColor.semanticSignals.colorConsistency
      && explicitPastColor.semanticSignals.explicitPastIssue
      && explicitPastColor.semanticSignals.explicitPastColorIssue
      && !explicitPastColor.semanticSignals.historicalFactQuestion
      && containsAny(explicitPastColorOutput, ["此前批次", "本轮明确提到"]),
    intents: explicitPastColor.detectedIntents,
    realNeed: explicitPastColor.realNeed
  };

  const vagueQuality = await analyze(store, "sales-lead-001", "质量靠谱吗？");
  const vagueQualityOutput = currentTurnOutput(vagueQuality);
  const vagueQualityCaseResult = {
    pass: vagueQuality.semanticSignals.qualityConcern
      && !containsAny(vagueQualityOutput, ["色差", "开裂", "变形", "含水率", "尺寸问题", "批次投诉"]),
    intents: vagueQuality.detectedIntents,
    realNeed: vagueQuality.realNeed
  };

  const weakBrowse = await analyze(store, "sales-lead-001", "再看看吧。");
  const weakBrowseOutput = currentTurnOutput(weakBrowse);
  const weakBrowseCaseResult = {
    pass: weakBrowse.semanticSignals.genericFallbackTriggered
      && !containsAny(weakBrowseOutput, ["价格问题", "质量问题", "交期问题", "自备料", "急单"]),
    intents: weakBrowse.detectedIntents,
    realNeed: weakBrowse.realNeed
  };

  const vagueDecision = await analyze(store, "sales-lead-001", "老板还没定。");
  const vagueDecisionOutput = currentTurnOutput(vagueDecision);
  const vagueDecisionCaseResult = {
    pass: vagueDecision.semanticSignals.decisionMakerIntent
      && vagueDecision.semanticSignals.decisionPending
      && !containsAny(vagueDecisionOutput, ["价格问题", "质量问题", "交期问题", "自备料", "急单"]),
    intents: vagueDecision.detectedIntents,
    realNeed: vagueDecision.realNeed
  };

  const qualityAsset = await prisma.arsenalItem.findFirst({
    where: { enterpriseId: "enterprise-local", businessPackId: "bp-sales-sample", id: "sales-mat-quality-consistency" }
  });
  const genericQualityReason = genericQuality.recommendedArsenalReasons?.["sales-mat-quality-consistency"] || "";
  const arsenalAssetMetadataLeakResult = {
    pass: Boolean(qualityAsset)
      && genericQuality.recommendedArsenalIds.includes("sales-mat-quality-consistency")
      && qualityAsset.script.includes("客户过去的色差问题")
      && !battleConsoleSource.includes("return item.script ||")
      && !battleConsoleSource.includes("<small>{item.script}</small>")
      && !containsAny(genericQualityReason, ["客户过去的", "过去的色差", "此前批次", "曾遇到色差"]),
    assetScriptContainsUnsafeHistoryTemplate: Boolean(qualityAsset?.script.includes("客户过去的色差问题")),
    renderedRecommendationReason: genericQualityReason
  };
  const genericKnowledgeReasons = store.buildGroundedArsenalReasons([{
    id: "generic-industry-example",
    title: "某客户曾遇到色差",
    category: "case",
    description: "一般行业案例：某客户曾遇到色差",
    script: "把某客户的过去色差作为案例说明"
  }], genericQuality.semanticSignals);
  const genericKnowledgeReason = genericKnowledgeReasons["generic-industry-example"];
  const businessPackGenericToCustomerLeakResult = {
    pass: !containsAny(genericKnowledgeReason, ["某客户", "曾遇到", "过去色差", "色差"]),
    renderedRecommendationReason: genericKnowledgeReason
  };
  const contextSafeUrgencyResult = await verifyContextSafeUrgency(store);
  const colorAcceptanceBoundaryResult = await verifyColorAcceptanceBoundary(store);
  const qualityOrderTrustBoundaryResult = await verifyQualityOrderTrustBoundary(store);
  const openDecisionComparisonBoundaryResult = await verifyOpenDecisionComparisonBoundary(store);
  const productMaterialQuestionBoundaryResult = await verifyProductMaterialQuestionBoundary(store);
  const unresolvedPastIssueBoundaryResult = await verifyUnresolvedPastIssueBoundary(store);
  const riskResponsibilityBoundaryResult = await verifyRiskResponsibilityBoundary(store);
  const considerationDeferralBoundaryResult = await verifyConsiderationDeferralBoundary(store);
  const discountRequestBoundaryResult = await verifyDiscountRequestBoundary(store);
  const warrantyCoverageBoundaryResult = await verifyWarrantyCoverageBoundary(store);
  const customerConfirmationPendingBoundaryResult = await verifyCustomerConfirmationPendingBoundary(store);

  const requiredCaseResults = [
    genericQualityCaseResult,
    explicitColorConcernCaseResult,
    colorUniformityQuestionResult,
    colorUniformityArsenalResult,
    crackingQuestionResult,
    historicalFactQuestionResult,
    serviceComplaintResult,
    explicitPastColorCaseResult,
    vagueQualityCaseResult,
    weakBrowseCaseResult,
    vagueDecisionCaseResult,
    arsenalAssetMetadataLeakResult,
    businessPackGenericToCustomerLeakResult,
    contextSafeUrgencyResult,
    colorAcceptanceBoundaryResult,
    qualityOrderTrustBoundaryResult,
    openDecisionComparisonBoundaryResult,
    productMaterialQuestionBoundaryResult,
    unresolvedPastIssueBoundaryResult,
    riskResponsibilityBoundaryResult,
    considerationDeferralBoundaryResult,
    discountRequestBoundaryResult,
    warrantyCoverageBoundaryResult,
    customerConfirmationPendingBoundaryResult
  ];
  const fabricatedCustomerFactCount = reproductionViolationCount + requiredCaseResults.filter(item => !item.pass).length;

  let firstPass = 0;
  let secondPass = 0;
  for (const [intent, first, second] of scenarioPairs) {
    const firstAnalysis = await analyze(store, "sales-lead-001", first);
    const secondAnalysis = await analyze(store, "sales-lead-001", second);
    if (firstAnalysis.detectedIntents.includes(intent) && !hasUngroundedCue(firstAnalysis, first)) firstPass += 1;
    if (secondAnalysis.detectedIntents.includes(intent) && !hasUngroundedCue(secondAnalysis, second)) secondPass += 1;
  }

  let weakPass = 0;
  let weakUnknown = 0;
  for (const message of weakInputs) {
    for (const customerId of ["sales-lead-001", "sales-lead-002"]) {
      const analysis = await analyze(store, customerId, message);
      const rendered = currentTurnOutput(analysis);
      const historicalTerms = customerId === "sales-lead-001" ? ["自备料", "急单", "整单成本"] : ["色差", "稳定交付", "交付不稳定"];
      if (!historicalTerms.some(term => rendered.includes(term) && !message.includes(term)) && !hasUngroundedCue(analysis, message)) weakPass += 1;
      if (analysis.realNeed.includes("待澄清")) weakUnknown += 1;
    }
  }

  let crossScenarioPass = 0;
  for (const [, message] of scenarioPairs.slice(0, 10)) {
    const [analysisA, analysisB, analysisAReturn] = await Promise.all([
      analyze(store, "sales-lead-001", message),
      analyze(store, "sales-lead-002", message),
      analyze(store, "sales-lead-001", message)
    ]);
    if (analysisA.realNeed === analysisB.realNeed && analysisA.realNeed === analysisAReturn.realNeed
      && JSON.stringify(analysisA.detectedIntents) === JSON.stringify(analysisB.detectedIntents)
      && currentTurnOutput(analysisA) === currentTurnOutput(analysisAReturn)) crossScenarioPass += 1;
  }

  const result = {
    status: fabricatedCustomerFactCount === 0 ? "PASS" : "FAIL",
    sourceRoot,
    fabricatedCustomerFactCount,
    reproductionResults,
    genericQualityCaseResult,
    explicitColorConcernCaseResult,
    colorUniformityQuestionResult,
    colorUniformityArsenalResult,
    crackingQuestionResult,
    historicalFactQuestionResult,
    serviceComplaintResult,
    explicitPastColorCaseResult,
    vagueQualityCaseResult,
    weakBrowseCaseResult,
    vagueDecisionCaseResult,
    arsenalAssetMetadataLeakResult,
    businessPackGenericToCustomerLeakResult,
    contextSafeUrgencyResult,
    colorAcceptanceBoundaryResult,
    qualityOrderTrustBoundaryResult,
    openDecisionComparisonBoundaryResult,
    productMaterialQuestionBoundaryResult,
    unresolvedPastIssueBoundaryResult,
    riskResponsibilityBoundaryResult,
    considerationDeferralBoundaryResult,
    discountRequestBoundaryResult,
    warrantyCoverageBoundaryResult,
    customerConfirmationPendingBoundaryResult,
    coreNeedCurrentTurnLeakResult: fabricatedCustomerFactCount === 0 ? "PASS" : "FAIL",
    twentyScenarioFirstPass: `${firstPass}/20`,
    twentyScenarioSecondPass: `${secondPass}/20`,
    weakInputResult: `${weakPass}/20 factual-boundary; ${weakUnknown}/20 remained unknown`,
    crossScenarioResult: `${crossScenarioPass}/10`,
    externalMessageSent: false,
    manualConfirmationPreserved: true
  };
  console.log(JSON.stringify(result, null, 2));
  if (!reportOnly) {
    assert.equal(fabricatedCustomerFactCount, 0, "all factual-grounding reproductions and required cases must be clean");
    assert.ok(requiredCaseResults.every(item => item.pass), "required Advisor and Arsenal factual-grounding cases must pass");
    assert.equal(weakPass, 20, "weak inputs must not leak persisted customer facts");
    assert.equal(crossScenarioPass, 10, "A/B/A current-turn interpretation must not cross-contaminate");
  }
}

main().finally(() => prisma.$disconnect()).catch(error => {
  console.error(error);
  process.exit(1);
});
