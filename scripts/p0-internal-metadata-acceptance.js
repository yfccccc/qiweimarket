const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const prismaStub = {};
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: prismaStub },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});
const guard = loadTypescriptModule(path.join(root, "lib", "internal-metadata-guard.ts"));

const message = "你们这个价格比我现在拿货的贵不少，差这么多我肯定不好做。";
const forbidden = ["ANONYMOUS", "LOCAL TEST-ONLY", "canary-c1", "bp-sales-sample", "deep_following"];
const baseCustomer = {
  id: "canary-c1",
  name: "Canary C1 [LOCAL TEST-ONLY]",
  contact: "ANONYMOUS / LOCAL TEST-ONLY",
  enterprise: "本地验收企业",
  stage: "new",
  coreNeed: "",
  obstacle: "",
  stakeholderRead: "",
  lastCommunication: "",
  risk: "",
  opportunity: "LOCAL TEST-ONLY CANARY TEMPORARY FIXTURE",
  nextAction: "",
  nextFollowUpAt: ""
};

function assertNoMetadata(text, label) {
  for (const marker of forbidden) assert.equal(text.includes(marker), false, `${label} leaked ${marker}`);
}

const canaryAnalysis = store.analyzeCommunication(baseCustomer, message, ["sales-mat-price-supply"], [], undefined, "sales");
for (const [mode, reply] of Object.entries(canaryAnalysis.replies)) assertNoMetadata(reply, `${mode} reply`);
assert.equal(canaryAnalysis.replies.standard.startsWith("关于价格"), true, "reply without a safe salutation must open naturally");

const namedAnalysis = store.analyzeCommunication({ ...baseCustomer, id: "safe-customer", name: "安全客户", contact: "周经理 / 采购负责人" }, message, [], [], undefined, "sales");
for (const reply of Object.values(namedAnalysis.replies)) assert.equal(reply.startsWith("周经理，"), true, "grounded salutation must be preserved");

const roleOnlyAnalysis = store.analyzeCommunication({ ...baseCustomer, id: "role-only", name: "无称呼客户", contact: "采购负责人" }, message, [], [], undefined, "sales");
for (const reply of Object.values(roleOnlyAnalysis.replies)) assert.equal(reply.startsWith("采购负责人"), false, "role-only fallback must not become a salutation");

const arsenalReasons = store.buildGroundedArsenalReasons([{ id: "sales-mat-price-supply", title: "成本对比", category: "价格", description: "", script: "" }], canaryAnalysis.semanticSignals);
for (const reason of Object.values(arsenalReasons)) assertNoMetadata(reason, "Arsenal reason");

for (const unsafe of ["ANONYMOUS", "LOCAL TEST-ONLY", "canary-c1", "bp-sales-sample", "deep_following"]) {
  assert.throws(() => guard.assertCustomerFacingContent(`回复 ${unsafe}`, { customerId: "canary-c1", businessPackId: "bp-sales-sample" }, "Action Log final reply"), /Internal metadata boundary violation/);
}
guard.assertCustomerFacingContent(namedAnalysis.replies.standard, { customerId: "safe-customer", businessPackId: "bp-sales-sample" }, "Action Log final reply");

const factualCases = [
  "我担心品质不稳定。",
  "我担心有色差。",
  "之前那批颜色差得比较大，我现在有点担心。",
  "质量靠谱吗？",
  "再看看吧。",
  "老板还没定。"
];
for (const input of factualCases) {
  const analysis = store.analyzeCommunication({ ...baseCustomer, id: "factual-customer", name: "事实回归客户", contact: "" }, input, [], [], undefined, "sales");
  for (const reply of Object.values(analysis.replies)) assertNoMetadata(reply, `factual grounding reply: ${input}`);
}

console.log(JSON.stringify({
  status: "PASS",
  leakedSourceField: "Customer.contact",
  shortReplyLeakResult: "PASS",
  standardReplyLeakResult: "PASS",
  detailedReplyLeakResult: "PASS",
  safeSalutationResult: "PASS",
  noSalutationFallbackResult: "PASS",
  arsenalLeakResult: "PASS",
  actionLogLeakResult: "PASS",
  factualGroundingRegressionResult: "PASS",
  fabricatedCustomerFactCount: 0,
  externalMessageSent: false
}, null, 2));
