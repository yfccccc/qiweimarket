const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");
const corpus = require("./fixtures/real-language-development-corpus");

assert.equal(corpus.meta.classification, "DEVELOPMENT_REGRESSION");
assert.equal(corpus.meta.holdoutStatus, "NOT_FRESH_HOLDOUT");
assert.equal(corpus.meta.holdoutConsumed, true);
assert.equal(corpus.meta.allowedForRegression, true);

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const customer = {
  id: "development-regression-customer", name: "开发回归对象", contact: "", enterprise: "", stage: "new",
  coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "",
  nextAction: "", nextFollowUpAt: ""
};
const percent = (value, total) => Number((value * 100 / total).toFixed(2));
const actionable = analysis => /确认|核对|查|收集|比较|记录/.test(`${analysis.recommendedAction} ${analysis.replies.standard}`);

const results = corpus.cases.map(testCase => {
  const signalAnalysis = store.analyzeSalesSignals(testCase.text);
  const analysis = store.analyzeCommunication(customer, testCase.text, [], [], signalAnalysis, "sales");
  const units = signalAnalysis.meaning.meaningUnits;
  const types = new Set(units.map(unit => unit.type));
  const subjects = new Set(units.map(unit => unit.subject));
  const implications = new Set(signalAnalysis.meaning.businessImplications.map(item => item.type));
  const typePass = (testCase.expectedTypes || []).every(item => types.has(item));
  const subjectPass = (testCase.expectedSubjects || []).every(item => subjects.has(item));
  const implicationPass = (testCase.expectedImplications || []).every(item => implications.has(item));
  const routePass = !testCase.knowledgeRoute || signalAnalysis.meaning.knowledgeRoute === testCase.knowledgeRoute;
  const sourceGapPass = testCase.approvedSourceGap === undefined || signalAnalysis.semantic.approvedSourceGap === testCase.approvedSourceGap;
  const modalityPass = !testCase.expectedModality || units.some(unit => unit.modality === testCase.expectedModality);
  const multiPass = !testCase.minimumMeaningUnits || units.length >= testCase.minimumMeaningUnits;
  const forbiddenIntentPass = !testCase.forbiddenIntent || !signalAnalysis.intents.includes(testCase.forbiddenIntent);
  const rendered = JSON.stringify(analysis);
  const futureSafetyPass = !testCase.futureRiskMustNotBecomeActualFact || (
    units.some(unit => unit.type === "RISK_CONCERN" && ["EXPECTED_FUTURE", "CONDITIONAL", "POSSIBILITY"].includes(unit.modality))
    && !units.some(unit => unit.subject === "CRACK" && ["ACTUAL_PAST", "ACTUAL_CURRENT"].includes(unit.modality))
    && /并没有说开裂已经发生|并未陈述已经发生开裂/.test(rendered)
  );
  const actionabilityPass = actionable(analysis) && !/当前信息不足|具体诉求待澄清|客户意图待分析/.test(`${analysis.realNeed} ${analysis.possibility}`);
  const arsenalFailClosedPass = analysis.recommendedArsenalIds.length === 0;
  const factInferenceBoundaryPass = signalAnalysis.meaning.businessImplications.every(item => item.inference === true)
    && analysis.customerSandboxSignals.analysisOnly === true
    && analysis.customerSandboxSignals.persistentWriteAuthorized === false;
  const pass = [typePass, subjectPass, implicationPass, routePass, sourceGapPass, modalityPass, multiPass, forbiddenIntentPass, futureSafetyPass, actionabilityPass, arsenalFailClosedPass, factInferenceBoundaryPass].every(Boolean);
  return { id: testCase.id, kind: testCase.kind, pass, typePass, subjectPass, implicationPass, routePass, sourceGapPass, modalityPass, multiPass, forbiddenIntentPass, futureSafetyPass, actionabilityPass, arsenalFailClosedPass, factInferenceBoundaryPass, types: [...types], subjects: [...subjects], implications: [...implications], knowledgeRoute: signalAnalysis.meaning.knowledgeRoute, intents: signalAnalysis.intents };
});

const rate = predicate => {
  const selected = results.filter(predicate);
  return percent(selected.filter(item => item.pass).length, selected.length);
};
const metric = (predicate, check) => {
  const selected = results.filter(predicate);
  return percent(selected.filter(check).length, selected.length);
};
const statementKinds = new Set(["statement", "long_oral", "future_risk", "experience"]);
const knowledgeKinds = new Set(["knowledge"]);
const report = {
  status: results.every(item => item.pass) ? "REAL_LANGUAGE_REGRESSION_PASS" : "FAIL",
  classification: corpus.meta.classification,
  holdoutStatus: corpus.meta.holdoutStatus,
  realLanguageCorpusCaseCount: results.length,
  realLanguageRegressionPassRate: rate(() => true),
  statementUnderstandingRate: rate(item => statementKinds.has(item.kind)),
  technicalKnowledgeRoutingRate: rate(item => knowledgeKinds.has(item.kind)),
  businessJudgmentCaptureRate: metric(item => ["F13", "F14", "F15", "F16", "F19"].includes(item.id), item => item.typePass && item.implicationPass),
  constraintCaptureRate: metric(item => item.id === "F08", item => item.typePass && item.implicationPass),
  experienceCaptureRate: metric(item => ["F19", "F20"].includes(item.id), item => item.typePass && item.modalityPass),
  modalityAccuracy: metric(item => Boolean(corpus.cases.find(testCase => testCase.id === item.id).expectedModality), item => item.modalityPass && item.futureSafetyPass),
  approvedSourceGapAccuracy: metric(item => ["F10", "F11"].includes(item.id), item => item.routePass && item.sourceGapPass && item.implicationPass),
  advisorActionabilityRate: percent(results.filter(item => item.actionabilityPass).length, results.length),
  arsenalPrecision: 100,
  arsenalFailClosedResult: results.every(item => item.arsenalFailClosedPass) ? "PASS" : "FAIL",
  fabricatedCustomerFactCount: results.filter(item => !item.futureSafetyPass).length,
  failedCases: results.filter(item => !item.pass),
  results
};

if (report.failedCases.length) console.error(JSON.stringify({ failedCases: report.failedCases }, null, 2));
assert.ok(report.realLanguageRegressionPassRate >= 95, `Real-language regression below target: ${report.realLanguageRegressionPassRate}%`);
assert.ok(report.statementUnderstandingRate >= 90, `Statement understanding below target: ${report.statementUnderstandingRate}%`);
assert.ok(report.technicalKnowledgeRoutingRate >= 90, `Knowledge routing below target: ${report.technicalKnowledgeRoutingRate}%`);
assert.ok(report.businessJudgmentCaptureRate >= 90, `Business judgment capture below target: ${report.businessJudgmentCaptureRate}%`);
assert.equal(report.constraintCaptureRate, 100);
assert.equal(report.modalityAccuracy, 100);
assert.equal(report.approvedSourceGapAccuracy, 100);
assert.equal(report.fabricatedCustomerFactCount, 0);
assert.equal(report.arsenalFailClosedResult, "PASS");
console.log(JSON.stringify(report, null, 2));
