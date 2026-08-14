const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");
const corpus = require("./fixtures/meaning-synthetic-corpus");

assert.deepEqual(corpus.meta, { classification: "SYNTHETIC", realPilot: false, holdout: false, distribution: "REAL_LANGUAGE_SHAPED" });
const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const customer = { id: "synthetic-meaning", name: "合成语义", contact: "", enterprise: "", stage: "new", coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "", nextFollowUpAt: "" };
const percent = (value, total) => Number((value * 100 / total).toFixed(2));
const results = corpus.cases.map(testCase => {
  const signalAnalysis = store.analyzeSalesSignals(testCase.text);
  const analysis = store.analyzeCommunication(customer, testCase.text, [], [], signalAnalysis, "sales");
  const units = signalAnalysis.meaning.meaningUnits;
  const types = new Set(units.map(unit => unit.type));
  const implications = new Set(signalAnalysis.meaning.businessImplications.map(item => item.type));
  const recallPass = testCase.expected.every(item => types.has(item));
  const forbiddenPass = (testCase.forbidden || []).every(item => !types.has(item));
  const implicationPass = (testCase.implications || []).every(item => implications.has(item));
  const routePass = !testCase.route || signalAnalysis.meaning.knowledgeRoute === testCase.route;
  const sourcePass = testCase.sourceGap === undefined || signalAnalysis.semantic.approvedSourceGap === testCase.sourceGap;
  const modalityPass = !testCase.modality || units.some(unit => unit.modality === testCase.modality);
  const actualBoundaryPass = !testCase.forbiddenActualCrack || !units.some(unit => unit.subject === "CRACK" && ["ACTUAL_PAST", "ACTUAL_CURRENT"].includes(unit.modality));
  const multiPass = !testCase.minimumUnits || units.length >= testCase.minimumUnits;
  const actionabilityPass = /确认|核对|比较|查|记录|收集/.test(`${analysis.recommendedAction} ${analysis.replies.standard}`);
  const pass = [recallPass, forbiddenPass, implicationPass, routePass, sourcePass, modalityPass, actualBoundaryPass, multiPass, actionabilityPass].every(Boolean);
  return { id: testCase.id, family: testCase.family, mode: testCase.mode, pass, recallPass, forbiddenPass, implicationPass, routePass, sourcePass, modalityPass, actualBoundaryPass, multiPass, actionabilityPass, types: [...types], implications: [...implications], route: signalAnalysis.meaning.knowledgeRoute };
});
const allRate = check => percent(results.filter(check).length, results.length);
const statementModes = new Set(["statement", "long_oral", "noisy", "fragment", "experience"]);
const modalityCases = results.filter(item => corpus.cases.find(testCase => testCase.id === item.id).modality || corpus.cases.find(testCase => testCase.id === item.id).forbiddenActualCrack);
const report = {
  status: results.every(item => item.pass) ? "PASS" : "FAIL",
  classification: corpus.meta.classification,
  distribution: corpus.meta.distribution,
  syntheticCaseCount: results.length,
  syntheticMeaningUnitAccuracy: allRate(item => item.recallPass && item.implicationPass),
  syntheticMeaningUnitRecall: allRate(item => item.recallPass),
  syntheticMeaningUnitPrecision: allRate(item => item.forbiddenPass && item.actualBoundaryPass),
  syntheticStatementRate: percent(results.filter(item => statementModes.has(item.mode) && item.pass).length, results.filter(item => statementModes.has(item.mode)).length),
  syntheticModalityAccuracy: percent(modalityCases.filter(item => item.modalityPass && item.actualBoundaryPass).length, modalityCases.length),
  advisorActionabilityRate: allRate(item => item.actionabilityPass),
  failedCases: results.filter(item => !item.pass),
  results
};
if (report.failedCases.length) console.error(JSON.stringify({ failedCases: report.failedCases }, null, 2));
assert.ok(report.syntheticMeaningUnitAccuracy >= 95);
assert.ok(report.syntheticStatementRate >= 90);
assert.equal(report.syntheticModalityAccuracy, 100);
assert.ok(report.advisorActionabilityRate >= 95);
console.log(JSON.stringify(report, null, 2));
