const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");
const store = loadTypescriptModule(path.resolve(__dirname, "../lib/battle-store.ts"), { "@/lib/prisma": { prisma: {} } });
const guard = loadTypescriptModule(path.resolve(__dirname, "../lib/internal-metadata-guard.ts"));
const customer = { id: "polish-fixture", name: "合成客户", contact: "周经理", enterprise: "", stage: "new", coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "", nextFollowUpAt: "" };
const cases = [
  ["价格比较", "你们价格有点高，和现在供应商相比有什么优势？"],
  ["普通询价", "请按普通询价给我报个价"],
  ["产品介绍", "你们主要做什么产品？"],
  ["折扣", "再便宜10%今天就定。"],
  ["交付", "这个订单什么时候能交付？"],
  ["暂缓", "我再考虑一下，过几天再说。"],
  ["未来风险", "我担心以后会开裂。"],
  ["已发生品质问题", "最近几个批次已经出现色差和轻微开裂，需要我提供什么资料？"]
];
const results = [];
for (const [name, input] of cases) {
  const analysis = store.analyzeCommunication(customer, input, [], [], store.analyzeSalesSignals(input), "sales");
  for (const [mode, maximum] of [["short", 100], ["standard", 180], ["detailed", 260]]) {
    const reply = analysis.replies[mode];
    assert.ok(reply.length > 0 && reply.length <= maximum, `${name}/${mode}: length`);
    assert.equal((reply.match(/[？?]/g) || []).length, 1, `${name}/${mode}: one key question`);
    assert.doesNotMatch(reply, /未经确认|影响分析|这对销售意味着|我理解您明确提到|您表达的是|作为AI|这里对客户表达的分析/, `${name}/${mode}: report narration`);
    assert.match(reply.split(/[？?]/)[1], /我|核对|准备|保留/, `${name}/${mode}: actionable closing`);
    guard.assertCustomerFacingContent(reply, {}, "reply");
    if (name === "普通询价") assert.doesNotMatch(reply, /门店|经销|区域|老板/);
    if (name === "未来风险") assert.doesNotMatch(reply, /已经出现|已经发生|已经开裂/);
    if (name === "已发生品质问题") assert.match(reply, /已经出现.*色差.*开裂/);
    if (name === "交付") assert.doesNotMatch(reply, /今天|明天|\d+天|保证/);
  }
  assert.doesNotMatch(analysis.recommendedAction, /^(?:进一步了解客户需求|持续跟进)[。！]?$/);
  results.push({ scenario: name, status: "PASS", standard: analysis.replies.standard, nextAction: analysis.recommendedAction });
}
// Concise replies must stay concise; no arbitrary minimum-length padding.
const concise = guard.sanitizeAdvisorVisibleOutput({ replies: { short: "好的，收到。", standard: "好的，收到。", detailed: "好的，收到。" }, recommendedAction: "收到照片后核对批次" });
assert.equal(concise.replies.detailed, "好的，收到。");
assert.match(guard.formatSalesNextAction("持续跟进"), /产品、预算和期望时间/);
assert.match(guard.formatSalesNextAction("等待客户提供照片；收到后核对批次"), /^等待客户/);
console.log(JSON.stringify({ status: "SALES_ASSISTANT_POLISH_PASS", provider: "local deterministic output; no live Ark call", results }, null, 2));
