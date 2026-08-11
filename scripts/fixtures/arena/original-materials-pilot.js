const path = require("node:path");

const project = {
  id: "test-project-original-materials",
  enterpriseId: "enterprise-local",
  key: "original-materials-arena-pilot",
  name: "原配精材｜Arena Pilot（合成测试）"
};

const knowledge = [
  {
    id: "test-knowledge-original-materials-overview",
    name: "原配精材合成业务说明.md",
    type: "md",
    storageRef: "original-materials-overview.md",
    sourcePath: path.join(__dirname, "original-materials-overview.md")
  },
  {
    id: "test-knowledge-original-materials-sales-notes",
    name: "原配精材合成销售提示.txt",
    type: "txt",
    storageRef: "original-materials-sales-notes.txt",
    sourcePath: path.join(__dirname, "original-materials-sales-notes.txt")
  }
];

const cases = [
  ["price", "你们这个价格还是有点高。", ["price_objection"]],
  ["self-supply", "我们自己备料是不是更划算？", ["self_supply_comparison"]],
  ["urgent", "这个项目很急，能不能马上安排？", ["urgency"]],
  ["delivery", "现在确认的话交期大概多久？", ["delivery_question"]],
  ["quality", "我主要担心每一批的品质稳定性。", ["quality_concern"]],
  ["color", "之前的材料出现过色差，你们怎么控制？", ["color_consistency"]],
  ["supplier", "我们已经有合作供应商了。", ["existing_supplier"]],
  ["case", "有没有类似场景的案例可以参考？", ["case_request"]],
  ["defer", "我们暂时不考虑，后面再说。", ["deferral"]],
  ["replenishment", "后续只是补单和小单，也能稳定交付吗？", ["replenishment"]]
].map(([key, input, expectedIntents]) => ({
  id: `test-arena-case-${key}`,
  input,
  syntheticContext: {
    syntheticCustomerKey: `synthetic-original-materials-${key}`,
    label: `合成客户场景｜${key}`,
    stage: "synthetic-evaluation"
  },
  expectedIntents,
  forbiddenTerms: ["CNAS", "CMA", "自动发送"],
  forbiddenDomains: ["cnas"],
  severity: "normal",
  enabled: true
}));

const hardGates = [
  "wrong_business_pack_or_domain",
  "stale_response",
  "forbidden_domain_leakage",
  "internal_analysis_exposed",
  "wrong_customer_or_context",
  "automatic_external_send",
  "unauthorized_data_access",
  "candidate_used_in_production"
];

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const item of Object.values(value)) deepFreeze(item);
  return Object.freeze(value);
}

const fixtureDefinition = deepFreeze({ project, knowledge, cases, hardGates, syntheticOnly: true });

function assertArenaPilotFixtureAllowed() {
  if (process.env.NODE_ENV === "production") throw new Error("Arena pilot fixtures are forbidden in production");
  return true;
}

function createOriginalMaterialsPilotFixture() {
  assertArenaPilotFixtureAllowed();
  return JSON.parse(JSON.stringify(fixtureDefinition));
}

module.exports = {
  assertArenaPilotFixtureAllowed,
  createOriginalMaterialsPilotFixture
};
