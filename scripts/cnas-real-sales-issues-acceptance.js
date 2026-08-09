const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const storePath = path.join(root, "lib", "battle-store.ts");
const consolePath = path.join(root, "components", "battle-console.tsx");
const storeSource = fs.readFileSync(storePath, "utf8");
const consoleSource = fs.readFileSync(consolePath, "utf8");

const customer = {
  id: "lead-001", enterpriseId: "enterprise-local", businessPackId: "bp-cnas-sample",
  name: "苏州衡准医疗器械检测中心", contact: "张总 / 质量负责人", stage: "deep_following",
  coreNeed: "已有 CMA，评估部分检测项目推进 CNAS 的启动条件",
  obstacle: "人员授权、设备校准、方法验证、体系运行记录和资料完整度待核对",
  stakeholderRead: "质量负责人推进，需实验室主任和决策人参与正式评估",
  lastCommunication: "客户询问 CNAS 与 CMA 区别、周期、费用、风险和当前启动时机。",
  risk: "不得在基础未确认前承诺周期、费用或结果", opportunity: "客户意向明确且愿意补充资料",
  nextAction: "发送自查表、基础条件评估表和前期资料清单，预约正式评估", nextFollowUpAt: new Date("2026-08-05T09:00:00.000Z")
};

const arsenal = [
  ["mat-001", "CNAS认可申请条件自查表.pdf"], ["mat-002", "CNAS认可流程与周期说明.pdf"],
  ["mat-003", "实验室申请CNAS前期资料清单.docx"], ["mat-004", "CNAS与CMA区别说明.pdf"],
  ["mat-005", "实验室基础条件评估表.xlsx"], ["mat-006", "CNAS认可常见风险点说明.pdf"],
  ["mat-007", "CNAS咨询服务推进计划.pptx"], ["mat-008", "CNAS首次沟通问题清单.docx"]
].map(([id, title]) => ({ id, title, category: "CNAS", description: title, script: title }));

const phrases = [
  { id: "reply-004", title: "费用预算", content: "费用应先评估再判断。" },
  { id: "reply-009", title: "是否启动", content: "结合基础条件和申请范围判断。" },
  { id: "reply-006", title: "风险", content: "不能承诺结果。" }
];

const prisma = {
  businessPack: { findMany: async () => [{ id: "bp-cnas-sample", enterpriseId: "enterprise-local", enabled: true }] },
  customer: { findFirst: async () => customer },
  arsenalItem: { findMany: async () => arsenal },
  replyPhrase: { findMany: async () => phrases }
};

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

(async () => {
  const store = loadStore();
  const investmentVariants = [
    "预算又不低", "老板觉得现在投入有点早", "现在再花这笔钱值吗",
    "刚做完CMA又搞CNAS成本太高", "今年不想再追加这么多投入", "有没有必要现在就花这个钱"
  ];
  const delayVariants = [
    "今年不做有什么影响", "今年证书不是非拿不可", "明年再做是不是也可以",
    "现在客户还没有硬性要求", "今年先不启动问题大吗", "晚几个月做会不会影响业务"
  ];
  const pilotVariants = [
    "先从微生物做", "先拿几个项目试试", "能不能只做一小部分",
    "先选最急的几个项目", "不想一下子全范围铺开", "能不能先跑一个小范围看看"
  ];
  for (const fixture of investmentVariants) assert.equal(store.detectCnasSalesSignals(fixture).investmentResistance, true, `investment variant missed: ${fixture}`);
  for (const fixture of delayVariants) assert.equal(store.detectCnasSalesSignals(fixture).delayIntent, true, `delay variant missed: ${fixture}`);
  for (const fixture of pilotVariants) assert.equal(store.detectCnasSalesSignals(fixture).pilotIntent, true, `pilot variant missed: ${fixture}`);

  const timelineVariants = [
    "多久可以下来", "正常得几个月", "现在开始年底来得及吗",
    "整个时间怎么排", "哪个阶段最耗时间", "最快什么时候能推进完"
  ];
  const blockerVariants = [
    "有什么卡点难点", "最容易卡在哪", "哪块最麻烦",
    "哪些问题会拖进度", "我们现在最需要补什么", "一般都是哪里过不了"
  ];
  const ownershipVariants = [
    "谁来负责这事", "我们安排谁牵头", "双方怎么分工",
    "你们具体负责什么", "哪些人需要参与", "后面谁盯进度"
  ];
  for (const fixture of timelineVariants) assert.equal(store.detectCnasSalesSignals(fixture).timelineIntent, true, `timeline variant missed: ${fixture}`);
  for (const fixture of blockerVariants) assert.equal(store.detectCnasSalesSignals(fixture).blockerIntent, true, `blocker variant missed: ${fixture}`);
  for (const fixture of ownershipVariants) assert.equal(store.detectCnasSalesSignals(fixture).ownershipIntent, true, `ownership variant missed: ${fixture}`);

  const executionCombinations = [
    ["整个周期怎么安排，哪些环节容易耽误，双方分别怎么分工", [true, true, true]],
    ["正常几个月能完成，哪些问题会拖进度", [true, true, false]],
    ["年底能不能完成，我们安排谁对接", [true, false, true]],
    ["最麻烦的是哪块，你们负责处理哪些", [false, true, true]],
    ["从现在开始什么时候能拿到", [true, false, false]],
    ["实验室主任需要参与吗", [false, false, true]],
    ["我们再内部讨论一下", [false, false, false]]
  ];
  for (const [fixture, expected] of executionCombinations) {
    const signals = store.detectCnasSalesSignals(fixture);
    assert.deepEqual([signals.timelineIntent, signals.blockerIntent, signals.ownershipIntent], expected, `execution combination mismatch: ${fixture}`);
    assert.equal(signals.genericFallbackTriggered, !expected.some(Boolean), `execution fallback mismatch: ${fixture}`);
  }

  const failedBlindSentence = "多久可以下来？有什么卡点难点？谁来负责这事";
  const failedBlindSignals = store.detectCnasSalesSignals(failedBlindSentence);
  assert.deepEqual([failedBlindSignals.timelineIntent, failedBlindSignals.blockerIntent, failedBlindSignals.ownershipIntent, failedBlindSignals.genericFallbackTriggered], [true, true, true, false]);
  const failedBlindAnalysis = await store.analyzeCustomer({ customerId: "lead-001", businessPackId: "bp-cnas-sample", communication: failedBlindSentence });
  assert.deepEqual(failedBlindAnalysis.recommendedArsenalIds.slice(0, 3), ["mat-002", "mat-006", "mat-007"]);
  for (const expectedText of ["周期取决于", "人员授权", "质量负责人牵头", "30分钟", "双方责任清单"]) assert.equal(failedBlindAnalysis.replies.standard.includes(expectedText), true, `execution reply missing: ${expectedText}`);

  const executionBlindSentence = "排期大概怎么走，哪些环节最容易返工，咱们两边分别安排什么人跟进？";
  const executionBlindSignals = store.detectCnasSalesSignals(executionBlindSentence);
  assert.deepEqual([executionBlindSignals.timelineIntent, executionBlindSignals.blockerIntent, executionBlindSignals.ownershipIntent, executionBlindSignals.genericFallbackTriggered], [true, true, true, false]);

  const combinations = [
    ["现在投入是不是太多了，今年不急，先做几个项目看看", [true, true, true]],
    ["这笔费用现在有压力，能否只做一部分", [true, false, true]],
    ["明年再启动可以吗，先从一个领域开始", [false, true, true]],
    ["目前花这笔钱是否值得", [true, false, false]],
    ["先挑几个项目做个试点", [false, false, true]],
    ["请介绍一下你们的服务内容", [false, false, false]]
  ];
  for (const [fixture, expected] of combinations) {
    const signals = store.detectCnasSalesSignals(fixture);
    assert.deepEqual([signals.investmentResistance, signals.delayIntent, signals.pilotIntent], expected, `combination mismatch: ${fixture}`);
    assert.equal(signals.genericFallbackTriggered, !expected.some(Boolean), `fallback mismatch: ${fixture}`);
  }

  const secondRealSalesSentence = "我们老板觉得现在投入有点早，先拿微生物几个项目试试行不行？反正今年证书也不是非拿不可。";
  const secondSignals = store.detectCnasSalesSignals(secondRealSalesSentence);
  assert.deepEqual([secondSignals.investmentResistance, secondSignals.delayIntent, secondSignals.pilotIntent, secondSignals.pilotScope, secondSignals.genericFallbackTriggered], [true, true, true, "microbiology", false]);
  const secondAnalysis = await store.analyzeCustomer({ customerId: "lead-001", businessPackId: "bp-cnas-sample", communication: secondRealSalesSentence });
  assert.deepEqual(secondAnalysis.recommendedArsenalIds.slice(0, 2), ["mat-005", "mat-004"]);
  for (const expectedText of ["现在不必直接做全范围投入", "暂缓", "微生物几个项目", "基础条件评估表", "30分钟"]) assert.equal(secondAnalysis.replies.standard.includes(expectedText), true, `second reply missing: ${expectedText}`);

  const blindSentence = "账上最近比较紧，认证计划往后排排，先挑一个检测方向做个小批量验证吧。";
  const blindSignals = store.detectCnasSalesSignals(blindSentence);
  assert.deepEqual([blindSignals.investmentResistance, blindSignals.delayIntent, blindSignals.pilotIntent, blindSignals.genericFallbackTriggered], [true, true, true, false]);

  const communication = "预算又不低，今年不做有什么影响？能不能先从微生物小范围开始？";
  const analysis = await store.analyzeCustomer({ customerId: "lead-001", businessPackId: "bp-cnas-sample", communication });

  assert.deepEqual(analysis.detectedIntents, ["investment_concern", "delay_impact", "pilot_start"]);
  assert.equal(analysis.realNeed.includes("投入时机"), true);
  assert.equal(analysis.realNeed.includes("暂缓启动"), true);
  assert.equal(analysis.realNeed.includes("微生物项目"), true);
  assert.equal(analysis.replies.standard.includes("全范围投入"), true);
  assert.equal(analysis.replies.standard.includes("未必影响现有 CMA"), true);
  assert.equal(analysis.replies.standard.includes("微生物"), true);
  assert.equal(analysis.replies.standard.includes("30分钟"), true);
  assert.deepEqual(analysis.recommendedArsenalIds.slice(0, 2), ["mat-005", "mat-004"]);
  assert.notEqual(analysis.realNeed, customer.coreNeed);

  assert.match(consoleSource, /onInput=\{event => setFollowUpAt\(event\.currentTarget\.value\)\}/);
  assert.match(consoleSource, /key=\{`\$\{packId\}:\$\{customer\.id\}`\}/);
  assert.match(consoleSource, /defaultValue=\{followUpAt\}/);
  assert.doesNotMatch(consoleSource, /type="date" value=\{followUpAt\}/);
  assert.match(consoleSource, /followUpInputRef\.current\?\.value \|\| followUpAt/);
  assert.match(consoleSource, /confirmedFollowUpAt \? `\$\{confirmedFollowUpAt\}T09:00:00\.000Z`/);
  assert.equal((consoleSource.match(/setFollowUpAt\(/g) || []).length, 4, "only customer reset, save sync, date input and change may set follow-up date");
  assert.equal(consoleSource.includes("确认回复并复制或承接草稿"), true);
  assert.equal(consoleSource.includes("回到企业微信人工发送"), true);
  assert.equal(consoleSource.includes("确认已发送后保存作战记录"), true);

  console.log(JSON.stringify({
    status: "PASS",
    semanticVariantCounts: { investment: investmentVariants.length, delay: delayVariants.length, pilot: pilotVariants.length, decisionCombinations: combinations.length, timeline: timelineVariants.length, blocker: blockerVariants.length, ownership: ownershipVariants.length, executionCombinations: executionCombinations.length },
    failedBlindSignals,
    executionBlindSentence,
    executionBlindSignals,
    secondRealSalesSignals: secondSignals,
    blindSentence,
    blindSignals,
    detectedIntents: analysis.detectedIntents,
    priorityDocuments: analysis.recommendedArsenalIds.slice(0, 2),
    customerReplyDirect: true,
    manualFollowUpDateGuarded: true,
    operationOrderVisible: true
  }, null, 2));
})().catch(error => { console.error(error); process.exit(1); });
