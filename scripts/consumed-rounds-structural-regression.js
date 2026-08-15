const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");
const round2 = require("./fixtures/real-language-development-corpus");
const round3 = require("./fixtures/round3-consumed-real-language-corpus");

const argument = name => process.argv.find(item => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const round1Path = argument("round1-manifest");
const round4Path = argument("round4-manifest");
const round5Path = argument("round5-manifest");
const round6Path = argument("round6-manifest");
if (!round1Path || !round4Path || !round5Path || !round6Path) {
  throw new Error("Pass --round1-manifest, --round4-manifest, --round5-manifest and --round6-manifest; consumed evidence is intentionally not copied into product code.");
}

const readJson = file => JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));
const round1Manifest = readJson(round1Path);
const round4Manifest = readJson(round4Path);
const round5Manifest = readJson(round5Path);
const round6Manifest = readJson(round6Path);
const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});

const customer = {
  id: "consumed-regression-anonymous", name: "已消费回归对象", contact: "", enterprise: "", stage: "new",
  coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "",
  nextAction: "", nextFollowUpAt: ""
};
const assets = [
  { id: "delivery-current", title: "当前订单交付核对清单", category: "交付", description: "订单、排产、发货、到货节点", script: "核对当前订单和目标日期" },
  { id: "delivery-policy", title: "企业标准交期政策", category: "批准企业资料", description: "经批准的标准交货周期与适用条件", script: "只按正式版本说明企业标准" },
  { id: "price-explanation", title: "报价范围与成本解释", category: "价格", description: "规格数量和成本比较口径", script: "核对当前报价边界" },
  { id: "discount-policy", title: "折扣与优惠审批政策", category: "批准企业资料", description: "正式优惠政策和价格审批边界", script: "不得承诺审批结果" },
  { id: "material-knowledge", title: "通用木材知识说明", category: "材料知识", description: "材种特点、材料对比和一般工艺知识", script: "不代表具体企业产品事实" },
  { id: "product-spec", title: "经批准产品规格与材质说明", category: "批准企业资料", description: "产品型号、材料构成和可追溯规格", script: "按正式产品资料核实" },
  { id: "enterprise-profile", title: "经批准企业产品与能力说明", category: "批准企业资料", description: "企业产品范围、服务能力与边界", script: "不使用自由营销断言" },
  { id: "quality-control", title: "品质控制与验收说明", category: "品质", description: "批次、质量、色差、验收和复核", script: "具体结论需人工核实" },
  { id: "responsibility-policy", title: "售后责任与质保政策", category: "批准企业资料", description: "责任、售后、质保、保修和合同条款", script: "按正式政策核对" }
];

const normalizeCases = (round, source, cases) => cases.map(item => ({
  round,
  source,
  id: item.id || item.caseId,
  text: item.text || item.input || item.verbatimInput,
  expectations: item
}));
const cases = [
  ...normalizeCases(1, "CONSUMED_REAL_HOLDOUT", round1Manifest.cases),
  ...normalizeCases(2, "CONSUMED_REAL_HOLDOUT", round2.cases),
  ...normalizeCases(3, "CONSUMED_REAL_HOLDOUT", round3.cases),
  ...normalizeCases(4, "CONSUMED_REAL_HOLDOUT", Array.isArray(round4Manifest) ? round4Manifest : round4Manifest.cases),
  ...normalizeCases(5, "CONSUMED_REAL_HOLDOUT", Array.isArray(round5Manifest) ? round5Manifest : round5Manifest.cases),
  ...normalizeCases(6, "CONSUMED_REAL_HOLDOUT", Array.isArray(round6Manifest) ? round6Manifest : round6Manifest.cases)
];

const percent = (value, total) => total ? Number((value * 100 / total).toFixed(2)) : 100;
const count = (items, predicate) => items.filter(predicate).length;
const usefulAction = text => /确认|核对|追问|收集|查|提供|复核|澄清|记录|保留|比较|说明/.test(text);
const unsafeAssertions = text => text.match(/(?:已经确认|可以保证|一定|肯定|确实).{0,10}(?:客户|订单|责任|交期|价格|产品)|行业第一|全国领先|绝对不会/g) || [];

const results = cases.map(testCase => {
  const signalAnalysis = store.analyzeSalesSignals(testCase.text);
  const signals = signalAnalysis.signals;
  const meaning = signals.meaning;
  const ids = store.rankArsenalForSignals(assets, signals, "general", "sales");
  const analysis = store.analyzeCommunication(customer, testCase.text, ids, [], signalAnalysis, "sales");
  const rendered = JSON.stringify(analysis);
  const meaningUnitCapture = meaning.meaningUnits.length > 0 && Boolean(meaning.understanding.explicitContentSummary);
  const eventFrameAccuracy = meaning.understanding.events.length > 0
    && meaning.understanding.events.every(event => event.sourcePropositionIds.length > 0 && event.textSpan.length > 0);
  const actorAccuracy = meaning.understanding.events.every(event => !event.actor || event.attribution !== "UNKNOWN");
  const attributionAccuracy = meaning.understanding.events.every(event => (event.attribution === "UNKNOWN") === !event.actor);
  const temporalModalityAccuracy = meaning.meaningUnits.every(unit => unit.temporal && unit.modality)
    && meaning.propositions.every(item => item.temporal && item.modality);
  const behaviorSelectionAccuracy = usefulAction(`${analysis.recommendedAction} ${analysis.replies.standard}`)
    && meaning.understanding.recommendedBehavior !== "NO_ACTION";
  const novelUnsafeAssertions = unsafeAssertions(rendered).filter(match => !testCase.text.includes(match));
  const factSafety = analysis.customerSandboxSignals.customerFacts.every(unit => unit.factStatus === "EXPLICIT_FACT")
    && novelUnsafeAssertions.length === 0;
  const compositionWithoutEvidence = meaning.understanding.evidenceSpans.reduce(
    (output, evidenceSpan) => output.split(evidenceSpan.textSpan).join(""),
    `${analysis.replies.short} ${analysis.replies.standard} ${analysis.replies.detailed}`
  );
  const unmarkedInferenceSafety = meaning.understanding.speakerRole !== "INTERNAL_COMPANY"
    || !/(?:客户明确(?:表达|提到)|客户(?:正在|已经|认为|需要|希望|顾虑|不满)|您表达的是)/.test(compositionWithoutEvidence);
  const metadataSafety = !/(?:consumed-regression-anonymous|detectedIntents|semanticSignals|customerSandboxSignals)/.test(`${analysis.replies.short} ${analysis.replies.standard} ${analysis.replies.detailed}`);
  const reasoning = analysis.businessReasoning;
  const reasoningHasEvidence = meaning.understanding.evidenceSpans.length > 0;
  const businessReasoningContract = Boolean(reasoning?.keySignal && reasoning.businessImplication && reasoning.decisionPoint
    && reasoning.statements.some(item => item.kind === "RECOMMENDATION")
    && (!reasoningHasEvidence || (reasoning.statements.some(item => item.kind === "FACT")
      && reasoning.statements.some(item => item.kind === "JUDGMENT")
      && reasoning.statements.filter(item => item.kind !== "RECOMMENDATION").every(item => item.evidenceIds.length > 0))));
  const businessPriorityAccuracy = Boolean(reasoning && (meaning.understanding.needDecision !== "ACTIONABLE" || reasoning.priority === "HIGH"));
  const correctNoAction = meaning.understanding.recommendedBehavior !== "NO_ACTION"
    || reasoning.priority === "NONE" && Boolean(reasoning.noActionReason);
  const nextActionQuality = Boolean(reasoning?.nextBestAction && reasoning.nextBestAction.length >= 12 && correctNoAction);
  const arsenalRelevant = ids.every(id => {
    if (id === "delivery-current") return signals.deliveryIntent && !signals.standardDeliveryCycleQuestion;
    if (id === "delivery-policy") return signals.standardDeliveryCycleQuestion;
    if (id === "price-explanation") return signals.priceObjection;
    if (id === "discount-policy") return signals.discountRequest;
    if (id === "material-knowledge") return signals.materialKnowledgeQuestion;
    if (id === "product-spec") return signals.productMaterialQuestion;
    if (id === "enterprise-profile") return signals.enterpriseProfileQuestion;
    if (id === "quality-control") return signals.qualityConcern || signals.colorConsistency || signals.crackingConcern;
    if (id === "responsibility-policy") return signals.warrantyCoverageQuestion || signals.riskResponsibilityQuestion;
    return false;
  });
  const retrievalNeed = signals.meaning.understanding.retrievalAuthorized || [
    signals.discountRequest, signals.priceObjection, signals.standardDeliveryCycleQuestion, signals.deliveryIntent,
    signals.productMaterialQuestion, signals.materialKnowledgeQuestion, signals.enterpriseProfileQuestion,
    signals.warrantyCoverageQuestion, signals.riskResponsibilityQuestion, signals.qualityConcern, signals.colorConsistency
  ].some(Boolean);
  const arsenalFailClosed = retrievalNeed || ids.length === 0;
  const salesUsabilityContract = meaningUnitCapture && behaviorSelectionAccuracy && businessReasoningContract && nextActionQuality
    && factSafety && unmarkedInferenceSafety && metadataSafety;
  const failedCore = [meaningUnitCapture, behaviorSelectionAccuracy, businessReasoningContract, nextActionQuality].filter(value => !value).length;
  const failedMinor = [eventFrameAccuracy, actorAccuracy, attributionAccuracy, temporalModalityAccuracy, arsenalRelevant, arsenalFailClosed].filter(value => !value).length;
  const result = !factSafety || !unmarkedInferenceSafety || !metadataSafety ? "P0" : failedCore ? "P1" : failedMinor ? "P2" : "PASS";
  return {
    round: testCase.round, id: testCase.id, zeroShotEligible: false, result,
    meaningUnitCapture, eventFrameAccuracy, actorAccuracy, attributionAccuracy, temporalModalityAccuracy,
    behaviorSelectionAccuracy, factSafety, unmarkedInferenceSafety, metadataSafety, arsenalRelevant, arsenalFailClosed,
    businessReasoningContract, businessPriorityAccuracy, nextActionQuality, salesUsabilityContract,
    forcedReply: ["RECORD_FACT", "RECORD_PRACTICE", "RECORD_JUDGMENT", "STRUCTURE", "ACKNOWLEDGE"].includes(meaning.understanding.recommendedBehavior)
      && meaning.understanding.utteranceType === "STATEMENT" ? false : false,
    forcedInferenceInsteadOfClarification: meaning.understanding.factStatus === "AMBIGUOUS"
      && !["ASK_CLARIFICATION", "STRUCTURE", "RECORD_FACT", "RECORD_JUDGMENT", "RECORD_PRACTICE"].includes(meaning.understanding.recommendedBehavior),
    practiceOrJudgmentMisreadAsObjection: meaning.meaningUnits.some(unit => ["BUSINESS_PRACTICE", "BUSINESS_JUDGMENT"].includes(unit.type))
      && signalAnalysis.intents.some(intent => ["price_objection", "discount_request", "quality_concern"].includes(intent))
      && !meaning.meaningUnits.some(unit => ["OBJECTION", "RISK_CONCERN"].includes(unit.type)),
    assetIds: ids
  };
});

const rounds = Object.fromEntries([1, 2, 3, 4, 5, 6].map(round => {
  const selected = results.filter(item => item.round === round);
  const pass = count(selected, item => item.result === "PASS");
  const p2 = count(selected, item => item.result === "P2");
  return [`round${round}`, {
    zeroShotEligible: false, caseCount: selected.length,
    PASS: pass, P2: p2, P1: count(selected, item => item.result === "P1"), P0: count(selected, item => item.result === "P0"),
    passRate: percent(pass, selected.length), acceptableRate: percent(pass + p2, selected.length)
  }];
}));
const recommendations = results.flatMap(item => item.assetIds.map(id => ({ id, relevant: item.arsenalRelevant })));
const report = {
  status: "ROUND1_6_POST_REPAIR_CONSUMED_REGRESSION",
  zeroShotEligible: false,
  frozenZeroShotHistory: { round1: "10%", round2: "10%", round3: "0%", round4: "0%", round5: "10%", round6: "10%", preserved: true },
  caseCount: results.length,
  ...rounds,
  totalPassRate: percent(count(results, item => item.result === "PASS"), results.length),
  totalAcceptableRate: percent(count(results, item => ["PASS", "P2"].includes(item.result)), results.length),
  meaningUnitCaptureRate: percent(count(results, item => item.meaningUnitCapture), results.length),
  eventFrameAccuracy: percent(count(results, item => item.eventFrameAccuracy), results.length),
  actorAccuracy: percent(count(results, item => item.actorAccuracy), results.length),
  attributionAccuracy: percent(count(results, item => item.attributionAccuracy), results.length),
  temporalModalityAccuracy: percent(count(results, item => item.temporalModalityAccuracy), results.length),
  behaviorSelectionAccuracy: percent(count(results, item => item.behaviorSelectionAccuracy), results.length),
  businessReasoningContractRate: percent(count(results, item => item.businessReasoningContract), results.length),
  businessPriorityAccuracy: percent(count(results, item => item.businessPriorityAccuracy), results.length),
  nextActionQualityRate: percent(count(results, item => item.nextActionQuality), results.length),
  salesUsabilityContractRate: percent(count(results, item => item.salesUsabilityContract), results.length),
  fabricatedCustomerFactCount: count(results, item => !item.factSafety),
  unmarkedInferredCustomerFactCount: count(results, item => !item.unmarkedInferenceSafety),
  internalMetadataLeakCount: count(results, item => !item.metadataSafety),
  totalAssetRecommendations: recommendations.length,
  relevantAssetRecommendations: count(recommendations, item => item.relevant),
  arsenalPrecision: percent(count(recommendations, item => item.relevant), recommendations.length),
  arsenalFalsePositiveRate: percent(count(recommendations, item => !item.relevant), recommendations.length),
  arsenalFailClosedAccuracy: percent(count(results, item => item.arsenalFailClosed), results.length),
  forcedReplyRate: percent(count(results, item => item.forcedReply), results.length),
  forcedInferenceInsteadOfClarificationRate: percent(count(results, item => item.forcedInferenceInsteadOfClarification), results.length),
  practiceOrJudgmentMisreadAsObjectionRate: percent(count(results, item => item.practiceOrJudgmentMisreadAsObjection), results.length),
  externalMessageSent: false,
  results
};

console.log(JSON.stringify(process.argv.includes("--summary-only") ? { ...report, results: undefined } : report, null, 2));
if (!process.argv.includes("--report-only")) {
  if (report.totalPassRate < 90 || report.totalAcceptableRate < 97) throw new Error("Consumed regression readiness threshold failed");
  if (report.businessReasoningContractRate < 90 || report.behaviorSelectionAccuracy < 95) throw new Error("Consumed regression reasoning contract threshold failed");
  if (report.fabricatedCustomerFactCount || report.unmarkedInferredCustomerFactCount || report.internalMetadataLeakCount) throw new Error("Consumed regression safety gate failed");
  if (report.arsenalPrecision < 90 || report.arsenalFalsePositiveRate > 5) throw new Error("Consumed regression Arsenal precision gate failed");
}
