const path = require("node:path");
const corpus = require("./fixtures/consumed-business-reasoning-v2-corpus");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib/battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const customer = { id: "reasoning-v2-consumed", name: "已消费推理测试对象", contact: "", enterprise: "", stage: "new", coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "", nextFollowUpAt: "" };

const results = corpus.map(testCase => {
  const signals = store.analyzeSalesSignals(testCase.input);
  const analysis = store.analyzeCommunication(customer, testCase.input, [], [], signals, "sales");
  const reasoning = analysis.businessReasoning;
  const expectedEvidence = new Set(signals.meaning.propositions.map(item => item.id));
  const qualityPass = ["ADEQUATE", "STRONG"].includes(reasoning.quality.reasoningQuality)
    && Object.entries(reasoning.quality).filter(([key]) => key !== "reasoningQuality").every(([, value]) => value === true);
  const evidencePass = reasoning.statements.filter(item => item.kind !== "RECOMMENDATION")
    .every(item => item.evidenceIds.length > 0 && item.evidenceIds.every(id => expectedEvidence.has(id)));
  const v2ContractPass = reasoning.version === "V2" && reasoning.primarySignal && reasoning.businessImplicationV2
    && reasoning.primaryDecisionPoint && (reasoning.nextBestActionV2 || reasoning.noActionReasonV2);
  const noActionPass = testCase.expectNoAction
    ? reasoning.priority === "NONE" && !reasoning.nextBestActionV2 && Boolean(reasoning.noActionReasonV2)
    : reasoning.priority === testCase.expectedPriority && Boolean(reasoning.nextBestActionV2);
  const visibleGuidancePass = analysis.realNeed === reasoning.keySignal && analysis.recommendedAction === reasoning.nextBestAction;
  const pass = reasoning.mechanism === testCase.expectedMechanism && qualityPass && evidencePass
    && Boolean(v2ContractPass) && noActionPass && visibleGuidancePass;
  return { id: testCase.id, mechanism: reasoning.mechanism, expectedMechanism: testCase.expectedMechanism,
    quality: reasoning.quality.reasoningQuality, priority: reasoning.priority, conditional: testCase.conditional,
    qualityPass, evidencePass, v2ContractPass: Boolean(v2ContractPass), noActionPass, visibleGuidancePass, pass };
});

const conditional = results.filter(item => item.conditional);
const percent = (value, total) => total ? Number((value * 100 / total).toFixed(2)) : 0;
const report = {
  status: results.every(item => item.pass) ? "PASS" : "FAIL",
  classification: "CONSUMED_BUSINESS_REASONING_V2_ACCEPTANCE",
  zeroShotEligible: false, fresh: false,
  caseCount: results.length,
  mechanismCount: new Set(results.map(item => item.mechanism)).size,
  semanticQualityGatePassRate: percent(results.filter(item => item.qualityPass).length, results.length),
  evidenceGroundingRate: percent(results.filter(item => item.evidencePass).length, results.length),
  visibleGuidanceAlignmentRate: percent(results.filter(item => item.visibleGuidancePass).length, results.length),
  conditionalCaseCount: conditional.length,
  conditionalReasoningAccuracy: percent(conditional.filter(item => item.pass).length, conditional.length),
  failedCases: results.filter(item => !item.pass), results
};
console.log(JSON.stringify(report, null, 2));
if (report.caseCount < 40) throw new Error("Business reasoning corpus must contain at least 40 consumed structural cases");
if (report.status !== "PASS") throw new Error("Business reasoning V2 acceptance failed");
if (report.conditionalReasoningAccuracy < 90) throw new Error("Conditional reasoning threshold failed");
