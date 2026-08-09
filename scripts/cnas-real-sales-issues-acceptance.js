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
  const communication = "预算又不低，今年不做有什么影响？能不能先从微生物小范围开始？";
  const analysis = await store.analyzeCustomer({ customerId: "lead-001", businessPackId: "bp-cnas-sample", communication });

  assert.deepEqual(analysis.detectedIntents, ["investment_concern", "delay_impact", "pilot_start"]);
  assert.equal(analysis.realNeed.includes("投入必要性"), true);
  assert.equal(analysis.realNeed.includes("延后启动"), true);
  assert.equal(analysis.realNeed.includes("小范围试点"), true);
  assert.equal(analysis.replies.standard.includes("预算"), true);
  assert.equal(analysis.replies.standard.includes("今年不启动不会影响现有 CMA"), true);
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
    detectedIntents: analysis.detectedIntents,
    priorityDocuments: analysis.recommendedArsenalIds.slice(0, 2),
    customerReplyDirect: true,
    manualFollowUpDateGuarded: true,
    operationOrderVisible: true
  }, null, 2));
})().catch(error => { console.error(error); process.exit(1); });
