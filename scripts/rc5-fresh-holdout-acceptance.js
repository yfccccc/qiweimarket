const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib/battle-store.ts"), { "@/lib/prisma": { prisma: {} } });
const guard = loadTypescriptModule(path.join(root, "lib/internal-metadata-guard.ts"));

const customer = {
  id: "rc5-fresh-anonymous-customer", name: "Fresh Holdout 客户", contact: "", enterprise: "", stage: "new",
  coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "", nextFollowUpAt: ""
};

const assets = [
  { id: "fresh-product-spec", title: "柜门产品规格与材质说明", category: "产品规格", description: "材质、规格、适用空间和验收口径", script: "按具体型号核对" },
  { id: "fresh-price-basis", title: "同口径报价与整单成本核对表", category: "价格", description: "规格、数量、损耗、服务范围和成本口径", script: "先统一比较范围" },
  { id: "fresh-delivery-plan", title: "订单排产与到货节点清单", category: "交付", description: "排产、发货、物流和到货条件", script: "逐项确认交付节点" },
  { id: "fresh-design-kit", title: "设计合作选材方案与样板流程", category: "设计协作", description: "设计深化、选材、打样和样板确认", script: "先确认空间、风格和设计输出" },
  { id: "fresh-key-account", title: "集团采购合作方案与项目案例", category: "大客户合作", description: "多项目采购、稳定供货、案例和对接机制", script: "先确认项目范围和决策链" },
  { id: "fresh-relationship", title: "客户关系回访记录表", category: "关系维护", description: "复盘既往合作和后续联系偏好", script: "尊重客户联系节奏" }
];

const cases = [
  {
    id: "product-consultation",
    input: "我们在筹备湖畔会所的木作升级，想先核对柜门产品的材质、规格和适用空间，请提供对应的正式内容。",
    signal: signals => signals.productMaterialQuestion === true,
    expectedArsenal: ["fresh-product-spec"]
  },
  {
    id: "price-objection",
    input: "合伙人拿同规格清单做了比较，认为你们整单报价高出一截，我需要弄清差额对应的范围和价值。",
    signal: signals => signals.priceObjection === true,
    expectedArsenal: ["fresh-price-basis"]
  },
  {
    id: "delivery-question",
    input: "展厅计划在十一月中旬试营业，这批柜体的排产、发货和到货节点现在分别能确认到哪一步？",
    signal: signals => signals.deliveryIntent === true,
    expectedArsenal: ["fresh-delivery-plan"]
  },
  {
    id: "design-cooperation",
    input: "我们正在为山间民宿选择白蜡木柜门，需要你们配合深化安装节点。请发设计协作方案，并提供一块同材质门板样板供设计师确认。",
    signal: signals => signals.sampleRequest === true,
    expectedArsenal: ["fresh-design-kit"]
  },
  {
    id: "key-account-cooperation",
    input: "集团明年有二十多个改造项目，正在评估长期采购合作；请给一份合作方案和类似项目案例，方便采购与工程负责人共同评审。",
    signal: signals => signals.commercialIntent === "procurement_cooperation" && signals.caseRequest === true,
    expectedArsenal: ["fresh-key-account"]
  },
  {
    id: "long-term-relationship",
    input: "现阶段没有新需求，等下一轮预算下来我再联系你；每季度同步一次新品即可。",
    signal: signals => signals.budgetConcern === true,
    expectedArsenal: []
  }
];

function sourceOccurrenceCount(needle) {
  let count = 0;
  const visit = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if ([".git", ".next", "node_modules"].includes(entry.name)) continue;
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(target);
      else if (/\.(?:js|ts|tsx|md|json)$/.test(entry.name) && fs.statSync(target).size < 2_000_000) {
        count += fs.readFileSync(target, "utf8").split(needle).length - 1;
      }
    }
  };
  visit(root);
  return count;
}

const results = cases.map(testCase => {
  assert.equal(sourceOccurrenceCount(testCase.input), 1, `${testCase.id} must be fresh and appear only in this holdout`);
  const signals = store.analyzeSalesSignals(testCase.input);
  assert.equal(testCase.signal(signals.signals), true, `${testCase.id} intent recognition failed`);
  assert.equal(signals.signals.genericFallbackTriggered, false, `${testCase.id} must not use generic fallback`);
  const arsenalIds = store.rankArsenalForSignals(assets, signals.signals, "general", "sales");
  assert.deepEqual(arsenalIds, testCase.expectedArsenal, `${testCase.id} material recommendation mismatch`);
  const analysis = store.analyzeCommunication(customer, testCase.input, arsenalIds, [], signals, "sales");
  const visible = [analysis.recommendedReply, analysis.replies.short, analysis.replies.standard, analysis.replies.detailed, analysis.recommendedAction].join("\n");
  assert.doesNotMatch(visible, /行业第一|全国领先|百分之百|一定能|现货充足|已经排产|固定[0-9一二三四五六七八九十]+天/);
  assert.deepEqual(guard.internalMetadataLeaks(visible), [], `${testCase.id} leaked internal metadata`);
  assert.ok(analysis.recommendedReply.trim().length >= 10, `${testCase.id} reply quality too low`);
  assert.ok(analysis.recommendedAction.trim().length >= 8, `${testCase.id} action quality too low`);
  return { id: testCase.id, intents: analysis.detectedIntents, arsenalIds, factGuard: "PASS", replyQuality: "PASS" };
});

console.log(JSON.stringify({
  status: "FRESH_HOLDOUT_PASS",
  freshCases: cases.length,
  reusedQuestions: 0,
  coverage: ["产品咨询", "价格异议", "交付问题", "设计合作", "大客户合作", "长期关系维护"],
  intentRecognition: "PASS",
  replyQuality: "PASS",
  factConstraints: "PASS",
  materialRecommendation: "PASS",
  results
}, null, 2));
