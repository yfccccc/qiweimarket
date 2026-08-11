const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const corpus = require("./fixtures/sales-signals/corpus");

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
  for (const fixture of corpus.investment) assert.equal(store.detectSalesSignals(fixture).investmentResistance, true, `investment variant missed: ${fixture}`);
  for (const fixture of corpus.delay) assert.equal(store.detectSalesSignals(fixture).delayIntent, true, `delay variant missed: ${fixture}`);
  for (const fixture of corpus.pilot) assert.equal(store.detectSalesSignals(fixture).pilotIntent, true, `pilot variant missed: ${fixture}`);
  for (const fixture of corpus.timeline) assert.equal(store.detectSalesSignals(fixture).timelineIntent, true, `timeline variant missed: ${fixture}`);
  for (const fixture of corpus.blocker) assert.equal(store.detectSalesSignals(fixture).blockerIntent, true, `blocker variant missed: ${fixture}`);
  for (const fixture of corpus.ownership) assert.equal(store.detectSalesSignals(fixture).ownershipIntent, true, `ownership variant missed: ${fixture}`);
  for (const fixture of corpus.negation) assert.equal(store.detectSalesSignals(fixture).investmentResistance, false, `investment false positive: ${fixture}`);
  for (const fixture of corpus.generic) assert.equal(store.analyzeSalesSignals(fixture).signals.genericFallbackTriggered, true, `generic fallback missed: ${fixture}`);

  for (const [fixture, expected] of corpus.executionCombinations) {
    const signals = store.detectSalesSignals(fixture);
    assert.deepEqual([signals.timelineIntent, signals.blockerIntent, signals.ownershipIntent], expected, `execution combination mismatch: ${fixture}`);
    assert.equal(signals.genericFallbackTriggered, !expected.some(Boolean), `execution fallback mismatch: ${fixture}`);
  }

  const failedBlindSentence = corpus.realSalesCases.execution;
  const failedBlindSignals = store.detectSalesSignals(failedBlindSentence);
  assert.deepEqual([failedBlindSignals.timelineIntent, failedBlindSignals.blockerIntent, failedBlindSignals.ownershipIntent, failedBlindSignals.genericFallbackTriggered], [true, true, true, false]);
  const failedBlindAnalysis = await store.analyzeCustomer({ customerId: "lead-001", businessPackId: "bp-cnas-sample", communication: failedBlindSentence });
  assert.deepEqual(failedBlindAnalysis.recommendedArsenalIds.slice(0, 3), ["mat-002", "mat-006", "mat-007"]);
  for (const expectedText of ["申请范围", "基础条件", "预审", "项目清单", "资料"]) assert.equal(failedBlindAnalysis.replies.standard.includes(expectedText), true, `execution reply missing: ${expectedText}`);
  for (const internalText of ["客户意图判断", "当前客户状态 / 关键顾虑", "回复策略说明", "下一步动作", "推荐资料"]) assert.equal(failedBlindAnalysis.replies.detailed.includes(internalText), false, `detailed customer reply leaked internal content: ${internalText}`);
  assert.equal(failedBlindAnalysis.replies.detailed.includes(customer.contact), true, "detailed customer reply must remain directly addressable");
  assert.equal(failedBlindAnalysis.replies.short.includes("1. 客户意图判断"), false);

  const executionBlindSentence = corpus.acceptedBlindCases.execution;
  const executionBlindSignals = store.detectSalesSignals(executionBlindSentence);
  assert.deepEqual([executionBlindSignals.timelineIntent, executionBlindSignals.blockerIntent, executionBlindSignals.ownershipIntent, executionBlindSignals.genericFallbackTriggered], [true, true, true, false]);

  for (const [fixture, expected] of corpus.decisionCombinations) {
    const signals = store.detectSalesSignals(fixture);
    assert.deepEqual([signals.investmentResistance, signals.delayIntent, signals.pilotIntent], expected, `combination mismatch: ${fixture}`);
    assert.equal(signals.genericFallbackTriggered, !expected.some(Boolean), `fallback mismatch: ${fixture}`);
  }

  const secondRealSalesSentence = corpus.realSalesCases.decision;
  const secondSignals = store.detectSalesSignals(secondRealSalesSentence);
  assert.deepEqual([secondSignals.investmentResistance, secondSignals.delayIntent, secondSignals.pilotIntent, secondSignals.pilotScope, secondSignals.genericFallbackTriggered], [true, true, true, "微生物", false]);
  const secondAnalysis = await store.analyzeCustomer({ customerId: "lead-001", businessPackId: "bp-cnas-sample", communication: secondRealSalesSentence });
  assert.deepEqual(secondAnalysis.recommendedArsenalIds.slice(0, 2), ["mat-005", "mat-004"]);
  for (const expectedText of ["投入", "申请范围", "轻量评估", "已有基础", "必须补齐"]) assert.equal(secondAnalysis.replies.standard.includes(expectedText), true, `second reply missing: ${expectedText}`);

  const blindSentence = corpus.acceptedBlindCases.decision;
  const blindSignals = store.detectSalesSignals(blindSentence);
  assert.deepEqual([blindSignals.investmentResistance, blindSignals.delayIntent, blindSignals.pilotIntent, blindSignals.genericFallbackTriggered], [true, true, true, false]);

  const communication = "预算又不低，今年不做有什么影响？能不能先从微生物小范围开始？";
  const analysis = await store.analyzeCustomer({ customerId: "lead-001", businessPackId: "bp-cnas-sample", communication });

  for (const expectedIntent of ["investment_concern", "delay_impact", "pilot_start", "budget_concern"]) assert.ok(analysis.detectedIntents.includes(expectedIntent), `combined analysis missed ${expectedIntent}`);
  assert.equal(analysis.realNeed.includes("投入时机"), true);
  assert.equal(analysis.realNeed.includes("暂缓启动"), true);
  assert.equal(analysis.realNeed.includes("微生物"), true);
  assert.equal(analysis.replies.short.length < analysis.replies.standard.length, true);
  assert.equal(analysis.replies.detailed.includes("客户意图判断"), false);
  assert.equal(analysis.replies.standard.includes("轻量评估"), true);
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
  assert.match(consoleSource, /replyDirty && !regenerateConfirmed/);
  assert.match(consoleSource, /重新生成并覆盖人工修改/);
  assert.match(storeSource, /export function analyzeSalesSignals/);
  assert.match(storeSource, /rankArsenalForSignals/);
  assert.doesNotMatch(storeSource, /if \(semanticSignals\.timelineIntent\) addScore\(\["mat-/);

  console.log(JSON.stringify({
    status: "PASS",
    semanticVariantCounts: { investment: corpus.investment.length, delay: corpus.delay.length, pilot: corpus.pilot.length, decisionCombinations: corpus.decisionCombinations.length, timeline: corpus.timeline.length, blocker: corpus.blocker.length, ownership: corpus.ownership.length, executionCombinations: corpus.executionCombinations.length, generic: corpus.generic.length, negation: corpus.negation.length },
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
    operationOrderVisible: true,
    dirtyReplyOverwriteGuarded: true,
    signalCalculationCentralized: true,
    documentRankingMetadataBased: true
  }, null, 2));
})().catch(error => { console.error(error); process.exit(1); });
