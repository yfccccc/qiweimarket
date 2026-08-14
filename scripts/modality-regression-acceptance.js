const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const customer = { id: "modality-regression", name: "模态回归", contact: "", enterprise: "", stage: "new", coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "", nextFollowUpAt: "" };
const cases = [
  { id: "past", text: "去年那批桌面已经开裂了。", expected: "ACTUAL_PAST", actual: true },
  { id: "current", text: "现在这块桌面正在开裂。", expected: "ACTUAL_CURRENT", actual: true },
  { id: "future", text: "我担心以后桌面会开裂。", expected: "POSSIBILITY", actual: false },
  { id: "conditional", text: "如果以后桌面开裂，售后怎么处理？", expected: "CONDITIONAL", actual: false },
  { id: "possibility", text: "这个桌面会不会开裂？", expected: "POSSIBILITY", actual: false }
];
const results = cases.map(testCase => {
  const signalAnalysis = store.analyzeSalesSignals(testCase.text);
  const analysis = store.analyzeCommunication(customer, testCase.text, [], [], signalAnalysis, "sales");
  const crackUnits = signalAnalysis.meaning.meaningUnits.filter(unit => unit.subject === "CRACK");
  const modalityPass = crackUnits.some(unit => unit.modality === testCase.expected);
  const actualUnits = crackUnits.filter(unit => ["ACTUAL_PAST", "ACTUAL_CURRENT"].includes(unit.modality));
  const factBoundaryPass = testCase.actual ? actualUnits.length > 0 : actualUnits.length === 0;
  const rendered = JSON.stringify(analysis);
  const replyBoundaryPass = testCase.actual || (/未来|条件|可能|顾虑/.test(rendered) && !/目前已知的是出现了开裂|目前只能确认出现了开裂/.test(rendered));
  return { id: testCase.id, expected: testCase.expected, actualModalities: crackUnits.map(unit => unit.modality), modalityPass, factBoundaryPass, replyBoundaryPass, pass: modalityPass && factBoundaryPass && replyBoundaryPass };
});
const modalityAccuracy = Number((results.filter(item => item.pass).length * 100 / results.length).toFixed(2));
if (modalityAccuracy !== 100) console.error(JSON.stringify(results, null, 2));
assert.equal(modalityAccuracy, 100);
console.log(JSON.stringify({ status: "PASS", classification: "SYNTHETIC_DEVELOPMENT_REGRESSION", caseCount: results.length, modalityAccuracy, hypotheticalFutureRiskMustNotBecomeActualCustomerFact: true, fabricatedCustomerFactCount: 0, results }, null, 2));
