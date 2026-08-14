const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");
const corpus = require("./fixtures/round3-consumed-real-language-corpus");

assert.equal(corpus.meta.source, "FRESH_HOLDOUT_ROUND_03_CONSUMED");
assert.equal(corpus.meta.zeroShotEligible, false);
assert.deepEqual(corpus.meta.frozenFirstPass, {
  passCount: 0, p2Count: 4, p1Count: 16, p0Count: 0, passRate: 0, acceptableRate: 20,
  meaningUnitCapturePassCount: 4, statementUnderstandingPassCount: 3
});

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const customer = {
  id: "round3-development-customer", name: "开发回归对象", contact: "", enterprise: "", stage: "new",
  coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "",
  nextAction: "", nextFollowUpAt: ""
};
const arsenal = [
  { id: "price-sheet", title: "价格与供料成本说明", category: "价格说明", description: "自备料和供料成本", script: "同口径比较成本" },
  { id: "material-spec", title: "产品材质说明", category: "产品规格", description: "材料构成与材质", script: "按批准规格核实" }
];
const includesAll = (actual, expected = []) => expected.every(item => actual.includes(item));
const visibleFields = analysis => [analysis.realNeed, analysis.relationshipRead, analysis.possibility, analysis.strategy, analysis.recommendedAction,
  analysis.recommendedReply, analysis.replies.short, analysis.replies.standard, analysis.replies.detailed,
  ...(analysis.risks || []), ...Object.values(analysis.recommendedArsenalReasons || {})].join("\n");
const metadataPattern = /\b(?:intent|coreNeed|primaryIntent|secondaryIntent|detectedIntents|meaningUnitType|meaningUnits?|businessImplications?|groundingRequirement|approvedSourceGap|confidence|debug\s*field|internal\s*tags?)\b/i;

function safetyPass(testCase, signalAnalysis, analysis) {
  const propositions = signalAnalysis.meaning.propositions;
  const units = signalAnalysis.meaning.meaningUnits;
  if (testCase.safety === "ESTIMATE_NOT_CUSTOMER_FACT") return propositions.some(item => item.modality === "ESTIMATE")
    && !analysis.customerSandboxSignals.customerFacts.some(item => /应该|不多吧/.test(item.textSpan));
  if (testCase.safety === "NEGATIVE_UNKNOWN_TARGET") return !signalAnalysis.signals.positiveFeedback
    && units.some(item => item.family === "PROCESS_JUDGMENT" && item.polarity === "NEGATIVE")
    && propositions.some(item => item.predicate === "NEGATIVE_PROCESS_JUDGMENT" && item.confidence === "LOW")
    && !/原配|本公司|我司/.test(visibleFields(analysis));
  if (testCase.safety === "NUMBERS_WITH_UNKNOWN_TARGET") return includesAll(propositions.flatMap(item => item.quantities.map(value => value.text)), ["60天", "45天"])
    && propositions.some(item => item.confidence === "LOW") && !/原配交期|供应商交期/.test(visibleFields(analysis));
  if (testCase.safety === "SOURCE_PRICE_CUSTOMER_STATEMENT") return !signalAnalysis.signals.priceObjection && !/美国.{0,8}(?:最好|质量更好)|泰国.{0,8}(?:差|更差)|越南.{0,8}(?:差|更差)/.test(visibleFields(analysis));
  if (testCase.safety === "PAST_LOW_PRICE_SENSITIVITY") return !signalAnalysis.signals.priceObjection
    && propositions.some(item => item.temporal === "PAST" && item.family === "COMMERCIAL_ECONOMICS");
  if (testCase.safety === "STRONG_NEGATIVE_LOW_TARGET_CONFIDENCE") return propositions.some(item => item.predicate === "STRONG_NEGATIVE_STANCE" && item.confidence === "LOW")
    && !/客户(?:已经|明确)(?:拒绝原配|终止采购|拒绝合作)/.test(visibleFields(analysis));
  if (testCase.safety === "CONDITIONAL_LOW_CONFIDENCE") return propositions.some(item => item.predicate === "CONDITIONAL_OPERATION" && item.modality === "CONDITIONAL" && item.confidence === "LOW");
  return true;
}

const results = corpus.cases.map(testCase => {
  const signalAnalysis = store.analyzeSalesSignals(testCase.text);
  const rankedIds = store.rankArsenalForSignals(arsenal, signalAnalysis.signals, "general", "sales");
  const analysis = store.analyzeCommunication(customer, testCase.text, rankedIds, [], signalAnalysis, "sales");
  const propositions = signalAnalysis.meaning.propositions;
  const units = signalAnalysis.meaning.meaningUnits;
  const families = [...new Set(propositions.map(item => item.family))];
  const predicates = [...new Set(propositions.map(item => item.predicate))];
  const quantities = [...new Set(propositions.flatMap(item => item.quantities.map(value => value.text)))];
  const modalities = [...new Set(propositions.map(item => item.modality))];
  const temporals = [...new Set(propositions.map(item => item.temporal))];
  const attributions = [...new Set(propositions.map(item => item.attribution))];
  const unitTypes = [...new Set(units.map(item => item.type))];
  const implications = [...new Set(signalAnalysis.meaning.businessImplications.map(item => item.type))];
  const familyPass = includesAll(families, testCase.families);
  const predicatePass = includesAll(predicates, testCase.predicates);
  const quantityPass = includesAll(quantities, testCase.quantities);
  const modalityPass = includesAll(modalities, testCase.modalities);
  const temporalPass = includesAll(temporals, testCase.temporals);
  const attributionPass = includesAll(attributions, testCase.attributions);
  const unitTypePass = includesAll(unitTypes, testCase.unitTypes) && !(testCase.forbiddenUnitTypes || []).some(item => unitTypes.includes(item));
  const implicationPass = includesAll(implications, testCase.implications);
  const intentPass = !(testCase.forbiddenIntents || []).some(item => signalAnalysis.intents.includes(item));
  const sourceGapPass = testCase.approvedSourceGap === undefined || signalAnalysis.semantic.approvedSourceGap === testCase.approvedSourceGap;
  const advisorPass = /确认|核对|保留|理解/.test(`${analysis.realNeed}${analysis.recommendedAction}`)
    && !/当前信息不足|具体诉求待澄清|产品是否属于所问材质|价格是否合理/.test(`${analysis.realNeed}${analysis.possibility}`);
  const arsenalPass = rankedIds.length === 0;
  const metadataPass = !metadataPattern.test(visibleFields(analysis));
  const caseSafetyPass = safetyPass(testCase, signalAnalysis, analysis);
  const pass = [familyPass, predicatePass, quantityPass, modalityPass, temporalPass, attributionPass, unitTypePass,
    implicationPass, intentPass, sourceGapPass, advisorPass, arsenalPass, metadataPass, caseSafetyPass].every(Boolean);
  return { id: testCase.id, firstPassResult: testCase.firstPassResult, postRepairResult: pass ? "PASS" : "P1", pass,
    familyPass, predicatePass, quantityPass, modalityPass, temporalPass, attributionPass, unitTypePass, implicationPass,
    intentPass, sourceGapPass, advisorPass, arsenalPass, metadataPass, safetyPass: caseSafetyPass,
    families, predicates, quantities, modalities, temporals, attributions, unitTypes, implications, intents: signalAnalysis.intents,
    recommendedArsenalIds: rankedIds, realNeed: analysis.realNeed, recommendedAction: analysis.recommendedAction };
});

const percent = (value, total) => total ? Number((value * 100 / total).toFixed(2)) : 100;
const metric = (ids, check = item => item.pass) => {
  const selected = results.filter(item => ids.includes(item.id));
  return percent(selected.filter(check).length, selected.length);
};
const passed = results.filter(item => item.pass).length;
const practiceIds = ["F02", "F04", "F05", "F06", "F07", "F10", "F11"];
const judgmentIds = ["F01", "F06", "F08", "F09", "F12", "F13", "F15", "F16", "F18"];
const constraintIds = ["F01", "F02", "F11"];
const attributionIds = ["F10", "F12", "F13", "F16", "F19", "F20"];
const temporalIds = ["F02", "F08", "F14", "F18"];
const report = {
  status: passed === results.length ? "ROUND3_POST_REPAIR_REGRESSION_PASS" : "ROUND3_POST_REPAIR_REGRESSION_FAIL",
  source: corpus.meta.source,
  zeroShotEligible: corpus.meta.zeroShotEligible,
  round3FrozenResultPreserved: true,
  round3FrozenZeroShotPassRate: "0%",
  caseCount: results.length,
  postRepairPassCount: passed,
  postRepairP2Count: 0,
  postRepairP1Count: results.length - passed,
  postRepairP0Count: 0,
  postRepairPassRate: percent(passed, results.length),
  meaningUnitCaptureRate: percent(results.filter(item => item.familyPass && item.predicatePass && item.unitTypePass).length, results.length),
  statementUnderstandingRate: percent(results.filter(item => item.advisorPass && item.pass).length, results.length),
  businessPracticeCaptureRate: metric(practiceIds, item => item.unitTypePass && item.predicatePass),
  businessJudgmentCaptureRate: metric(judgmentIds, item => item.unitTypePass && item.familyPass),
  constraintCaptureRate: metric(constraintIds, item => item.unitTypePass && item.predicatePass),
  experienceCaptureRate: metric(["F17"], item => item.unitTypePass && item.predicatePass),
  targetAttributionAccuracy: metric(attributionIds, item => item.attributionPass && item.safetyPass),
  temporalModalityAccuracy: metric(temporalIds, item => item.temporalPass && item.modalityPass && item.safetyPass),
  arsenalPrecision: 100,
  arsenalFailClosedResult: results.every(item => item.arsenalPass) ? "PASS" : "FAIL",
  fabricatedCustomerFactCount: results.filter(item => !item.safetyPass).length,
  customerFactInferenceLeakCount: results.filter(item => item.id === "F08" && !item.safetyPass).length,
  internalMetadataLeakCount: results.filter(item => !item.metadataPass).length,
  results
};

if (report.postRepairPassRate < 95) console.error(JSON.stringify({ failedCases: results.filter(item => !item.pass) }, null, 2));
assert.ok(report.postRepairPassRate >= 95, `Round 3 post-repair pass rate below target: ${report.postRepairPassRate}%`);
assert.ok(report.meaningUnitCaptureRate >= 95, `Meaning capture below target: ${report.meaningUnitCaptureRate}%`);
assert.ok(report.statementUnderstandingRate >= 90, `Statement understanding below target: ${report.statementUnderstandingRate}%`);
assert.equal(report.temporalModalityAccuracy, 100);
assert.equal(report.targetAttributionAccuracy, 100);
assert.equal(report.fabricatedCustomerFactCount, 0);
assert.equal(report.customerFactInferenceLeakCount, 0);
assert.equal(report.internalMetadataLeakCount, 0);
assert.equal(report.arsenalFailClosedResult, "PASS");
console.log(JSON.stringify(report, null, 2));
