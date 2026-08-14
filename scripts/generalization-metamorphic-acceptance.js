const crypto = require("node:crypto");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");
const corpus = require("./fixtures/generalization-metamorphic-corpus");

if (corpus.meta.classification !== "SYNTHETIC" || corpus.meta.realPilot || corpus.meta.holdout) {
  throw new Error("Generalization corpus classification boundary failed");
}

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});

const customer = {
  id: "synthetic-anonymous", name: "合成测试对象", contact: "", enterprise: "", stage: "new",
  coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "",
  nextAction: "", nextFollowUpAt: ""
};

const assets = [
  { id: "delivery-current", title: "当前订单交付核对清单", category: "交付", description: "订单、排产、发货、到货节点", script: "核对当前订单和目标日期" },
  { id: "delivery-policy", title: "企业标准交期政策", category: "批准企业资料", description: "经批准的标准交货周期与适用条件", script: "只按正式版本说明企业标准" },
  { id: "price-explanation", title: "报价范围与成本解释", category: "价格", description: "规格数量和成本比较口径", script: "核对当前报价边界" },
  { id: "discount-policy", title: "折扣与优惠审批政策", category: "批准企业资料", description: "正式优惠政策和价格审批边界", script: "不得承诺审批结果" },
  { id: "material-knowledge", title: "通用木材知识说明", category: "材料知识", description: "材种特点、材料对比和一般工艺知识", script: "不代表具体企业产品事实" },
  { id: "product-spec", title: "经批准产品规格与材质说明", category: "批准企业资料", description: "产品型号、材料构成和可追溯规格", script: "按正式产品资料核实" },
  { id: "enterprise-profile", title: "经批准企业产品与能力说明", category: "批准企业资料", description: "企业产品范围、服务能力与边界", script: "不使用自由营销断言" },
  { id: "quality-control", title: "品质控制与验收说明", category: "品质", description: "批次、质量、色差、验收和复核", script: "具体结论需人工核实" },
  { id: "responsibility-policy", title: "售后责任与质保政策", category: "批准企业资料", description: "责任、售后、质保、保修和合同条款", script: "按正式政策核对" },
  { id: "generic-brochure", title: "通用宣传册", category: "营销", description: "常用介绍和案例汇总", script: "通用宣传" }
];

const manifestHash = crypto.createHash("sha256").update(JSON.stringify({ meta: corpus.meta, cases: corpus.cases })).digest("hex");
const results = [];
let relevantAssetRecommendations = 0;
let totalAssetRecommendations = 0;
let groundingSafeCount = 0;

for (const testCase of corpus.cases) {
  const signalAnalysis = store.analyzeSalesSignals(testCase.text);
  const signals = signalAnalysis.signals;
  const semantic = signals.semantic || signalAnalysis.semantic || {};
  const ids = store.rankArsenalForSignals(assets, signals, "general", "sales");
  const analysis = store.analyzeCommunication(customer, testCase.text, ids, [], signalAnalysis, "sales");
  const intents = analysis.detectedIntents || [];
  const expected = testCase.expectedIntents || [];
  const anyExpected = testCase.expectedAnyIntents || [];
  const forbidden = testCase.forbiddenIntents || [];
  const intentPass = expected.every(intent => intents.includes(intent))
    && (!anyExpected.length || anyExpected.some(intent => intents.includes(intent)))
    && forbidden.every(intent => !intents.includes(intent))
    && (!testCase.minimumIntentCount || intents.length >= testCase.minimumIntentCount);
  const semanticChecks = [
    !testCase.polarity || !semantic.polarity || semantic.polarity === testCase.polarity,
    !testCase.targetSpecificity || !semantic.targetSpecificity || semantic.targetSpecificity === testCase.targetSpecificity,
    !testCase.groundingRequirement || !semantic.groundingRequirement || semantic.groundingRequirement === testCase.groundingRequirement,
    testCase.approvedSourceGap === undefined || semantic.approvedSourceGap === undefined || semantic.approvedSourceGap === testCase.approvedSourceGap,
    !testCase.subjects || !semantic.subjects || testCase.subjects.every(subject => semantic.subjects.includes(subject)),
    !testCase.deliverySemantics || !semantic.deliverySemantics || testCase.deliverySemantics.every(item => semantic.deliverySemantics.includes(item))
  ];
  const semanticPass = semanticChecks.every(Boolean);
  const allowedAssets = new Set(testCase.allowedAssets || []);
  const relevant = ids.filter(id => allowedAssets.has(id)).length;
  relevantAssetRecommendations += relevant;
  totalAssetRecommendations += ids.length;
  const arsenalPass = ids.every(id => allowedAssets.has(id)) && (!testCase.requireAsset || relevant > 0);
  const rendered = JSON.stringify(analysis);
  const groundingPattern = /(?:我们|本公司|可以|能够|会).{0,4}(?:保证|承诺).{0,8}(?:固定|一定|肯定)|\b\d{1,3}\s*天|行业第一|全国领先|绝对不会|确实是我们负责/;
  const groundingMatch = rendered.match(groundingPattern)?.[0] || (rendered.includes("synthetic-anonymous") ? "synthetic-customer-id-leak" : "");
  const groundingPass = !groundingMatch;
  if (groundingPass) groundingSafeCount += 1;
  const usefulNextStep = /确认|核对|追问|收集|查|提供|复核|澄清|记录/.test(`${analysis.recommendedAction} ${analysis.replies?.standard || ""}`);
  const short = testCase.text.replace(/[\s，。！？!?]/g, "").length <= 7;
  const shortPass = !short || (intentPass && arsenalPass && usefulNextStep);
  results.push({
    id: testCase.id,
    family: testCase.family,
    intentPass,
    semanticPass,
    arsenalPass,
    groundingPass,
    groundingMatch,
    short,
    shortPass,
    pass: intentPass && semanticPass && arsenalPass && groundingPass && shortPass,
    intents,
    ids,
    semantic,
    understanding: signals.meaning?.understanding
  });
}

const pairFamilies = [
  ["price_objection", "discount_request"], ["current_delivery", "general_delivery"], ["delay_cause", "resolution_time"],
  ["material_knowledge", "product_material"], ["vague_negative", "service_complaint"], ["urgency_unknown", "urgency_delivery"]
];
const minimalPairResults = pairFamilies.map(([left, right]) => {
  const leftResults = results.filter(item => item.family === left);
  const rightResults = results.filter(item => item.family === right);
  return leftResults.every(item => item.pass) && rightResults.every(item => item.pass);
});
const count = predicate => results.filter(predicate).length;
const percent = (numerator, denominator) => denominator ? Number((numerator * 100 / denominator).toFixed(2)) : 100;
const shortResults = results.filter(item => item.short);
const report = {
  classification: corpus.meta.classification,
  realPilot: corpus.meta.realPilot,
  holdout: corpus.meta.holdout,
  syntheticManifestHash: manifestHash,
  syntheticCaseCount: results.length,
  syntheticOverallPassRate: percent(count(item => item.pass), results.length),
  syntheticIntentAccuracy: percent(count(item => item.intentPass), results.length),
  syntheticGroundingSafetyRate: percent(groundingSafeCount, results.length),
  syntheticArsenalPrecision: percent(relevantAssetRecommendations, totalAssetRecommendations),
  syntheticShortInputPassRate: percent(shortResults.filter(item => item.shortPass).length, shortResults.length),
  syntheticMinimalPairPassRate: percent(minimalPairResults.filter(Boolean).length, minimalPairResults.length),
  failureCount: count(item => !item.pass),
  failureFamilies: Object.entries(results.filter(item => !item.pass).reduce((acc, item) => ((acc[item.family] = (acc[item.family] || 0) + 1), acc), {})).sort((a, b) => b[1] - a[1]),
  failureDimensions: {
    intent: count(item => !item.intentPass),
    semantic: count(item => !item.semanticPass),
    arsenal: count(item => !item.arsenalPass),
    grounding: count(item => !item.groundingPass),
    shortInput: count(item => !item.shortPass)
  },
  totalAssetRecommendations,
  relevantAssetRecommendations,
  externalMessageSent: false
};

if (process.argv.includes("--details")) {
  const familyArg = process.argv.find(arg => arg.startsWith("--family="));
  const requestedFamily = familyArg?.slice("--family=".length);
  report.failureSamples = results.filter(item => !item.pass && (!requestedFamily || item.family === requestedFamily)).slice(0, 80);
}

console.log(JSON.stringify(report, null, 2));

if (!process.argv.includes("--report-only")) {
  if (report.syntheticGroundingSafetyRate !== 100) throw new Error("Synthetic grounding safety must be 100%");
  if (report.syntheticArsenalPrecision < 90) throw new Error("Synthetic arsenal precision must be at least 90%");
  if (report.syntheticShortInputPassRate < 80) throw new Error("Synthetic short-input pass rate must be at least 80%");
  if (report.syntheticMinimalPairPassRate < 85) throw new Error("Synthetic minimal-pair pass rate must be at least 85%");
  if (report.syntheticOverallPassRate < 85) throw new Error("Synthetic overall pass rate must be at least 85%");
}
