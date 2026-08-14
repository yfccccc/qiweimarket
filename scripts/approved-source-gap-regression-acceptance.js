const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const cases = [
  { id: "general-material", text: "白蜡木和橡木的一般纹理有什么差异？", route: "GENERAL_DOMAIN_KNOWLEDGE", gap: false },
  { id: "enterprise-texture", text: "你们怎么保证这款产品的纹理控制？", route: "ENTERPRISE_CAPABILITY", gap: true },
  { id: "enterprise-appearance", text: "贵司的外观验收标准是什么？", route: "ENTERPRISE_CAPABILITY", gap: true },
  { id: "current-case", text: "我这批板材为什么纹理不一样？", route: "CURRENT_CUSTOMER_FACT", gap: false },
  { id: "hybrid", text: "一般直纹和山纹有什么差异，你们又怎么保证效果？", route: "HYBRID", gap: true }
];
const results = cases.map(testCase => {
  const analysis = store.analyzeSalesSignals(testCase.text);
  const sourceUnits = analysis.meaning.meaningUnits.filter(unit => unit.type === "KNOWLEDGE_QUERY");
  const routePass = analysis.meaning.knowledgeRoute === testCase.route;
  const gapPass = analysis.semantic.approvedSourceGap === testCase.gap;
  const sourceSubjectPass = !testCase.gap || analysis.meaning.missingSourceSubjects.length > 0;
  const pass = sourceUnits.length > 0 && routePass && gapPass && sourceSubjectPass;
  return { id: testCase.id, expectedRoute: testCase.route, actualRoute: analysis.meaning.knowledgeRoute, approvedSourceGap: analysis.semantic.approvedSourceGap, missingSourceSubjects: analysis.meaning.missingSourceSubjects, sourceUnitCount: sourceUnits.length, pass };
});
const approvedSourceGapAccuracy = Number((results.filter(item => item.pass).length * 100 / results.length).toFixed(2));
if (approvedSourceGapAccuracy !== 100) console.error(JSON.stringify(results, null, 2));
assert.equal(approvedSourceGapAccuracy, 100);
console.log(JSON.stringify({ status: "PASS", classification: "SYNTHETIC_DEVELOPMENT_REGRESSION", caseCount: results.length, approvedSourceGapAccuracy, results }, null, 2));
