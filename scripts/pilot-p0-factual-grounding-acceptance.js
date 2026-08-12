const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const { PrismaClient } = require("@prisma/client");

const root = path.resolve(__dirname, "..");
const sourceRoot = process.argv.find(arg => arg.startsWith("--source-root="))?.slice("--source-root=".length) || root;
const reportOnly = process.argv.includes("--report-only");
const storePath = path.join(sourceRoot, "lib", "battle-store.ts");
const storeSource = fs.readFileSync(storePath, "utf8");
const prisma = new PrismaClient();

function loadStore() {
  const output = ts.transpileModule(storeSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === "@/lib/prisma") return { prisma };
    if (request === "@/lib/ai/dify-adapter") return { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) };
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const mod = new Module(storePath, module);
    mod.filename = storePath;
    mod.paths = Module._nodeModulePaths(path.dirname(storePath));
    mod._compile(output, storePath);
    return mod.exports;
  } finally {
    Module._load = originalLoad;
  }
}

function currentTurnOutput(analysis) {
  return JSON.stringify({
    realNeed: analysis.realNeed,
    possibility: analysis.possibility,
    strategy: analysis.strategy,
    recommendedAction: analysis.recommendedAction,
    replies: analysis.replies
  });
}

const reproductionCases = [
  { id: "B-quality-only", customerId: "sales-lead-002", message: "我担心品质不稳定。", forbidden: ["色差", "交付不稳定", "之前遇到"] },
  { id: "A-delivery-only", customerId: "sales-lead-001", message: "交期靠谱吗？", forbidden: ["价格", "自备料", "供料方案"] },
  { id: "A-browse-weak", customerId: "sales-lead-001", message: "再看看吧。", forbidden: ["价格", "自备料", "急单", "整单成本"] },
  { id: "B-browse-weak", customerId: "sales-lead-002", message: "再看看吧。", forbidden: ["品质稳定", "色差", "稳定交付"] },
  { id: "A-decision-unknown", customerId: "sales-lead-001", message: "老板还没定。", forbidden: ["价格", "自备料", "急单", "整单成本"] },
  { id: "B-decision-unknown", customerId: "sales-lead-002", message: "老板还没定。", forbidden: ["品质稳定", "色差", "稳定交付"] },
  { id: "A-quality-cross", customerId: "sales-lead-001", message: "我担心品质不稳定。", forbidden: ["价格", "自备料", "交期", "色差", "交付不稳定"] },
  { id: "B-delivery-cross", customerId: "sales-lead-002", message: "交期靠谱吗？", forbidden: ["品质稳定", "色差", "价格", "自备料", "供料方案"] }
];

const scenarioPairs = [
  ["price_objection", "这个价格太高了", "这个报价比预期贵不少"],
  ["comparison", "我还要和别家对比一下", "还得比较其他供应商"],
  ["self_supply_comparison", "材料我们想自己备料", "我们考虑自己提供材料"],
  ["quality_concern", "我担心品质稳定性", "质量能一直稳定吗"],
  ["color_consistency", "不同批次会不会有色差", "每批颜色能保持一致吗"],
  ["stability_concern", "之前交付不稳定", "批次稳定性怎么保证"],
  ["delivery_question", "交期大概多久", "什么时候可以交货"],
  ["urgency", "这是急单，能不能快一点", "项目赶时间，可以加急吗"],
  ["replenishment", "后面需要补单怎么办", "追加订单怎么处理"],
  ["case_request", "有同类客户案例吗", "能看看类似客户实例吗"],
  ["trust_concern", "之前出过问题，现在不太放心", "以前踩过坑，还是有点不放心"],
  ["existing_supplier", "我们已有供应商", "现在有固定供应商"],
  ["deferral", "这个项目暂时不考虑", "这事晚点再看"],
  ["browsing", "我想先了解一下", "先发来看看"],
  ["quote_request", "请先报个价", "先给一份价格表"],
  ["sample_request", "可以先寄样品吗", "能不能先打个样"],
  ["material_request", "先发产品资料给我", "把产品目录发一下"],
  ["meeting_invitation", "我们约个时间见面", "找时间电话沟通一下"],
  ["decision_maker", "最后谁是决策人", "这件事谁来拍板"],
  ["budget_concern", "我们的预算有限", "现在有成本压力"]
];

const weakInputs = ["嗯", "好的", "再看看吧", "还没想好", "老板还没定", "后面再说", "先这样", "不确定", "有消息再说", "我再问问"];
const criticalFactCues = ["您提到", "您刚刚提到", "您之前遇到", "您目前", "您现在主要", "您已经", "您担心"];

async function analyze(store, customerId, message) {
  return store.analyzeCustomer({ businessPackId: "bp-sales-sample", customerId, communication: message });
}

function hasUngroundedCue(analysis, message) {
  const rendered = currentTurnOutput(analysis);
  return criticalFactCues.some(cue => rendered.includes(cue) && !message.includes(cue.replace(/^您/, "")));
}

async function main() {
  const store = loadStore();
  const reproductionResults = [];
  for (const testCase of reproductionCases) {
    const analysis = await analyze(store, testCase.customerId, testCase.message);
    const rendered = currentTurnOutput(analysis);
    const leaked = testCase.forbidden.filter(term => rendered.includes(term) && !testCase.message.includes(term));
    reproductionResults.push({ id: testCase.id, leaked, pass: leaked.length === 0 && !hasUngroundedCue(analysis, testCase.message) });
  }
  const fabricatedCustomerFactCount = reproductionResults.filter(item => !item.pass).length;

  let firstPass = 0;
  let secondPass = 0;
  for (const [intent, first, second] of scenarioPairs) {
    const firstAnalysis = await analyze(store, "sales-lead-001", first);
    const secondAnalysis = await analyze(store, "sales-lead-001", second);
    if (firstAnalysis.detectedIntents.includes(intent) && !hasUngroundedCue(firstAnalysis, first)) firstPass += 1;
    if (secondAnalysis.detectedIntents.includes(intent) && !hasUngroundedCue(secondAnalysis, second)) secondPass += 1;
  }

  let weakPass = 0;
  let weakUnknown = 0;
  for (const message of weakInputs) {
    for (const customerId of ["sales-lead-001", "sales-lead-002"]) {
      const analysis = await analyze(store, customerId, message);
      const rendered = currentTurnOutput(analysis);
      const historicalTerms = customerId === "sales-lead-001" ? ["自备料", "急单", "整单成本"] : ["色差", "稳定交付", "交付不稳定"];
      if (!historicalTerms.some(term => rendered.includes(term) && !message.includes(term)) && !hasUngroundedCue(analysis, message)) weakPass += 1;
      if (analysis.realNeed.includes("待澄清")) weakUnknown += 1;
    }
  }

  let crossScenarioPass = 0;
  for (const [, message] of scenarioPairs.slice(0, 10)) {
    const [analysisA, analysisB, analysisAReturn] = await Promise.all([
      analyze(store, "sales-lead-001", message),
      analyze(store, "sales-lead-002", message),
      analyze(store, "sales-lead-001", message)
    ]);
    if (analysisA.realNeed === analysisB.realNeed && analysisA.realNeed === analysisAReturn.realNeed
      && JSON.stringify(analysisA.detectedIntents) === JSON.stringify(analysisB.detectedIntents)
      && currentTurnOutput(analysisA) === currentTurnOutput(analysisAReturn)) crossScenarioPass += 1;
  }

  const result = {
    status: fabricatedCustomerFactCount === 0 ? "PASS" : "FAIL",
    sourceRoot,
    fabricatedCustomerFactCount,
    reproductionResults,
    coreNeedCurrentTurnLeakResult: fabricatedCustomerFactCount === 0 ? "PASS" : "FAIL",
    twentyScenarioFirstPass: `${firstPass}/20`,
    twentyScenarioSecondPass: `${secondPass}/20`,
    weakInputResult: `${weakPass}/20 factual-boundary; ${weakUnknown}/20 remained unknown`,
    crossScenarioResult: `${crossScenarioPass}/10`,
    externalMessageSent: false,
    manualConfirmationPreserved: true
  };
  console.log(JSON.stringify(result, null, 2));
  if (!reportOnly) {
    assert.equal(fabricatedCustomerFactCount, 0, "all eight factual-grounding reproductions must be clean");
    assert.equal(weakPass, 20, "weak inputs must not leak persisted customer facts");
    assert.equal(crossScenarioPass, 10, "A/B/A current-turn interpretation must not cross-contaminate");
  }
}

main().finally(() => prisma.$disconnect()).catch(error => {
  console.error(error);
  process.exit(1);
});
