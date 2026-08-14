const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const guard = loadTypescriptModule(path.join(root, "lib", "internal-metadata-guard.ts"));
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const customer = {
  id: "visible-surface-customer", name: "可见输出验收客户", contact: "", enterprise: "", stage: "new",
  coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "",
  nextAction: "", nextFollowUpAt: ""
};

const probes = [
  "没有标准 intent 也要分析",
  "不沿用历史 coreNeed 代替当前诉求",
  "primaryIntent=price_objection",
  "groundingRequirement: APPROVED_SOURCE_REQUIRED",
  "confidence=LOW",
  "meaningUnitType=BUSINESS_FACT"
];
for (const probe of probes) {
  const sanitized = guard.sanitizeVisibleSalesOutput(probe);
  assert.deepEqual(guard.internalMetadataLeaks(sanitized), [], `${probe} was not sanitized: ${sanitized}`);
}

const cases = [
  "你们嘛料采购多一点，体量大一点，价格上可能有一点优势。",
  "其实有些单子现买，材料现做，风险也挺高。",
  "他们是单独核算的，单独核算的。",
  "我说，有多远你就走多远。"
];
const visibleFields = analysis => [
  analysis.realNeed, analysis.relationshipRead, analysis.possibility, analysis.strategy, analysis.recommendedAction,
  analysis.recommendedReply, analysis.replies.short, analysis.replies.standard, analysis.replies.detailed,
  ...analysis.risks, ...Object.values(analysis.recommendedArsenalReasons || {})
];
let internalMetadataLeakCount = 0;
for (const communication of cases) {
  const signalAnalysis = store.analyzeSalesSignals(communication);
  const analysis = store.analyzeCommunication(customer, communication, [], [], signalAnalysis, "sales");
  for (const field of visibleFields(analysis)) internalMetadataLeakCount += guard.internalMetadataLeaks(field).length;
}
assert.equal(internalMetadataLeakCount, 0);
console.log(JSON.stringify({
  status: "VISIBLE_OUTPUT_METADATA_GATE_PASS",
  visibleSurfaceFamilies: ["Advisor Short", "Advisor Standard", "Advisor Detailed", "Customer Reply", "Suggested Action", "Sandbox", "Action Log", "Arsenal reason"],
  probeCount: probes.length,
  regressionCaseCount: cases.length,
  internalMetadataLeakCount
}, null, 2));
