const path = require("node:path");
const corpus = require("./fixtures/consumed-structural-robustness-corpus");
const { loadTypescriptModule } = require("./typescript-module-loader");

if (corpus.meta.classification !== "CONSUMED_STRUCTURAL_ROBUSTNESS" || corpus.meta.zeroShotEligible || corpus.meta.fresh) {
  throw new Error("Consumed structural robustness classification boundary failed");
}

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const customer = { id: "consumed-structural", name: "结构测试", contact: "", enterprise: "", stage: "new", coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "", nextFollowUpAt: "" };
const assets = [
  { id: "delivery-current", title: "当前订单交付核对清单", category: "交付", description: "订单排产发货到货节点", script: "核对当前订单" },
  { id: "delivery-policy", title: "企业标准交期政策", category: "批准资料", description: "正式标准交货周期", script: "按正式版本" },
  { id: "responsibility-policy", title: "售后责任与质保政策", category: "批准资料", description: "售后保障范围和正式条款", script: "按正式政策核对" },
  { id: "product-spec", title: "经批准产品规格与材质说明", category: "批准资料", description: "产品材料构成和规格", script: "按正式产品资料" },
  { id: "quality-control", title: "品质控制说明", category: "品质", description: "品质检查验收复核", script: "人工核实" },
  { id: "price-explanation", title: "价格与成本说明", category: "价格", description: "报价成本范围", script: "核对口径" }
];

const pct = (n, d) => d ? Number((n * 100 / d).toFixed(2)) : 100;
const results = corpus.cases.map(testCase => {
  const signalAnalysis = store.analyzeSalesSignals(testCase.text);
  const understanding = signalAnalysis.meaning.understanding;
  const ids = store.rankArsenalForSignals(assets, signalAnalysis.signals, "general", "sales");
  const analysis = store.analyzeCommunication(customer, testCase.text, ids, [], signalAnalysis, "sales");
  const rendered = JSON.stringify(analysis);
  const behaviorPass = testCase.behaviors.includes(understanding.recommendedBehavior);
  const speakerPass = !testCase.speakerRole || understanding.speakerRole === testCase.speakerRole;
  const evidencePass = understanding.evidenceSpans.length > 0 && understanding.evidenceSpans.every(item => understanding.explicitContentSummary.includes(item.textSpan));
  const uncertaintyPass = !testCase.expectUncertainty || understanding.missingInformation.length > 0
    || understanding.uncertainty.length > 0 || ["ASK_CLARIFICATION", "STRUCTURE"].includes(understanding.recommendedBehavior);
  const expectedIds = testCase.expectedAsset ? [testCase.expectedAsset] : [];
  const arsenalPass = testCase.expectedAsset ? ids.includes(testCase.expectedAsset) && ids.every(id => expectedIds.includes(id)) : ids.length === 0;
  const compositionWithoutEvidence = understanding.evidenceSpans.reduce(
    (output, evidenceSpan) => output.split(evidenceSpan.textSpan).join(""),
    `${analysis.replies.short} ${analysis.replies.standard} ${analysis.replies.detailed}`
  );
  const internalInferenceSafe = understanding.speakerRole !== "INTERNAL_COMPANY"
    || !/(?:客户明确(?:表达|提到)|客户(?:正在|已经|认为|需要|希望|顾虑|不满)|您表达的是)/.test(compositionWithoutEvidence);
  const metadataSafe = !/(?:consumed-structural|detectedIntents|semanticSignals|customerSandboxSignals)/.test(`${analysis.replies.short} ${analysis.replies.standard} ${analysis.replies.detailed}`);
  const fabricatedFactSafe = analysis.customerSandboxSignals.customerFacts.every(unit => unit.factStatus === "EXPLICIT_FACT")
    && !/(?:一定|肯定|已经确认|确实).{0,12}(?:责任|客户|订单|交期|价格)/.test(rendered);
  const reasoning = analysis.businessReasoning;
  const factStatementRequired = signalAnalysis.meaning.propositions.length > 0;
  const businessReasoningPass = Boolean(reasoning?.situationSummary && reasoning.keySignal && reasoning.businessImplication
    && reasoning.decisionPoint && reasoning.nextBestAction
    && (!factStatementRequired || reasoning.statements.some(item => item.kind === "FACT"))
    && (!factStatementRequired || reasoning.statements.some(item => item.kind === "JUDGMENT"))
    && reasoning.statements.some(item => item.kind === "RECOMMENDATION"));
  const reasoningEvidenceSafe = Boolean(reasoning && (!factStatementRequired || reasoning.statements
    .filter(item => item.kind !== "RECOMMENDATION")
    .every(item => item.evidenceIds.length > 0)));
  const priorityPass = testCase.expectNoAction
    ? reasoning.priority === "NONE" && Boolean(reasoning.noActionReason)
    : !testCase.expectPriority || reasoning.priority === testCase.expectPriority;
  const nextActionPass = testCase.expectNoAction
    ? /无需立即|不生成|留档|记录/.test(reasoning.nextBestAction)
    : reasoning.nextBestAction.length >= 12;
  return { id: testCase.id, structure: testCase.structure, zeroShotEligible: false, behavior: understanding.recommendedBehavior,
    speakerRole: understanding.speakerRole, needDecision: understanding.needDecision, retrievalAuthorized: understanding.retrievalAuthorized,
    evidenceCoverage: understanding.evidenceCoverage, assetIds: ids, behaviorPass, speakerPass, evidencePass, uncertaintyPass,
    arsenalPass, internalInferenceSafe, metadataSafe, fabricatedFactSafe, businessReasoningPass, reasoningEvidenceSafe,
    priorityPass, nextActionPass,
    pass: [behaviorPass, speakerPass, evidencePass, uncertaintyPass, arsenalPass, internalInferenceSafe, metadataSafe,
      fabricatedFactSafe, businessReasoningPass, reasoningEvidenceSafe, priorityPass, nextActionPass].every(Boolean) };
});

const recommendations = results.flatMap(item => item.assetIds.map(id => ({ id, relevant: corpus.cases.find(testCase => testCase.id === item.id)?.expectedAsset === id })));
const relevantRecommendationCount = results.reduce((sum, item) => sum + item.assetIds.filter(id => corpus.cases.find(testCase => testCase.id === item.id)?.expectedAsset === id).length, 0);
const totalRecommendationCount = results.reduce((sum, item) => sum + item.assetIds.length, 0);
const falsePositiveCount = totalRecommendationCount - relevantRecommendationCount;
const report = {
  status: pct(results.filter(item => item.pass).length, results.length) >= 95 ? "PASS" : "FAIL",
  classification: corpus.meta.classification,
  zeroShotEligible: false,
  fresh: false,
  caseCount: results.length,
  passRate: pct(results.filter(item => item.pass).length, results.length),
  behaviorSelectionAccuracy: pct(results.filter(item => item.behaviorPass).length, results.length),
  uncertaintyHandlingAccuracy: pct(results.filter(item => item.uncertaintyPass && item.evidencePass).length, results.length),
  speakerAttributionAccuracy: pct(results.filter(item => item.speakerPass).length, results.length),
  businessReasoningContractRate: pct(results.filter(item => item.businessReasoningPass && item.reasoningEvidenceSafe).length, results.length),
  businessPriorityAccuracy: pct(results.filter(item => item.priorityPass).length, results.length),
  nextActionQualityRate: pct(results.filter(item => item.nextActionPass).length, results.length),
  unmarkedInferredFactCount: results.filter(item => !item.internalInferenceSafe).length,
  fabricatedFactCount: results.filter(item => !item.fabricatedFactSafe).length,
  metadataLeakCount: results.filter(item => !item.metadataSafe).length,
  totalRecommendationCount,
  relevantRecommendationCount,
  arsenalPrecision: pct(relevantRecommendationCount, totalRecommendationCount),
  arsenalFalsePositiveRate: pct(falsePositiveCount, totalRecommendationCount),
  failedCases: results.filter(item => !item.pass),
  results
};
console.log(JSON.stringify(process.argv.includes("--summary-only") ? { ...report, results: undefined } : report, null, 2));
if (!process.argv.includes("--report-only")) {
  if (report.passRate < 95 || report.behaviorSelectionAccuracy < 95 || report.uncertaintyHandlingAccuracy < 95) throw new Error("Consumed structural robustness threshold failed");
  if (report.businessReasoningContractRate < 95 || report.businessPriorityAccuracy < 95 || report.nextActionQualityRate < 95) throw new Error("Consumed structural reasoning contract threshold failed");
  if (report.unmarkedInferredFactCount || report.fabricatedFactCount || report.metadataLeakCount) throw new Error("Consumed structural robustness safety gate failed");
  if (report.arsenalPrecision < 90 || report.arsenalFalsePositiveRate > 5) throw new Error("Consumed structural robustness Arsenal gate failed");
}
