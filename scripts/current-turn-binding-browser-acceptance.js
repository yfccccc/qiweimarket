const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { chromium } = require("playwright");

const prisma = new PrismaClient();
const baseUrl = `http://127.0.0.1:${process.env.BROWSER_ACCEPTANCE_PORT || "3216"}`;
const targetCustomerId = "lead-002";
const targetBusinessPackId = "bp-cnas-sample";
const salesCustomerId = "sales-lead-001";
const salesBusinessPackId = "bp-sales-sample";
const exactInput = "客户主要担心品质稳定性，之前使用其他供应商材料时出现过色差和交付不稳定。";
const marker = `current-turn-binding-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

async function analyze(page, message) {
  const input = page.getByRole("textbox", { name: "粘贴客户原话", exact: true });
  await input.fill(message);
  const requestPromise = page.waitForRequest(request => request.url().endsWith("/api/battle/analyze") && request.method() === "POST");
  const responsePromise = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().method() === "POST");
  await page.getByRole("button", { name: /开始分析|重新分析/, exact: true }).click();
  const [request, response] = await Promise.all([requestPromise, responsePromise]);
  const body = request.postDataJSON();
  const payload = await response.json();
  assert.equal(response.status(), 200, JSON.stringify(payload));
  await page.getByRole("heading", { name: "建议回复", exact: true }).waitFor();
  return { body, payload };
}

async function main() {
  assert.match(process.env.DATABASE_URL || "", /^postgresql:\/\/[^@]*@?127\.0\.0\.1:55434\/marketclaw_main_aligned_qa_acceptance/);
  const originalCustomer = await prisma.customer.findUniqueOrThrow({ where: { id: targetCustomerId } });
  const originalRecordIds = new Set((await prisma.battleRecord.findMany({ select: { id: true } })).map(record => record.id));
  let browser;
  const report = { marker, request: null, response: null, clips: {}, bestMaterial: "", moreMaterials: [], nextStep: "", record: null, outOfOrderBlocked: false, widths: {} };
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    await page.goto(`${baseUrl}/login`, { waitUntil: "load" });
    await page.getByRole("button", { name: "进入销售测试", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/");

    await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=${salesBusinessPackId}&customerId=${salesCustomerId}&context=manual`, { waitUntil: "load" });
    const priceInput = `【${marker}-A】你们报价比另一家高，我们自己备料是否更划算？`;
    await analyze(page, priceInput);
    assert.match(await page.getByRole("textbox", { name: "编辑回复", exact: true }).inputValue(), /价格|成本|报价/);

    await page.getByRole("combobox", { name: "切换当前客户", exact: true }).selectOption(targetCustomerId);
    await page.waitForURL(url => url.searchParams.get("customerId") === targetCustomerId);
    assert.equal(await page.getByRole("heading", { name: "建议回复", exact: true }).count(), 0, "switching customers must clear the previous analysis");
    assert.doesNotMatch(await page.getByRole("textbox", { name: "粘贴客户原话", exact: true }).inputValue(), /报价比另一家高/);

    const exact = await analyze(page, exactInput);
    report.request = exact.body;
    report.response = {
      analysisSessionId: exact.payload.analysisSessionId,
      recordId: exact.payload.record.id,
      primaryIntent: exact.payload.analysis.primaryIntent,
      domain: exact.payload.analysis.grounding.domain,
      recommendedArsenalIds: exact.payload.analysis.recommendedArsenalIds,
      summary: exact.payload.analysis.summary
    };
    assert.deepEqual({ enterpriseId: exact.body.enterpriseId, businessPackId: exact.body.businessPackId, customerId: exact.body.customerId, communication: exact.body.communication }, {
      enterpriseId: "enterprise-local", businessPackId: targetBusinessPackId, customerId: targetCustomerId, communication: exactInput
    });
    assert.equal(exact.payload.analysisSessionId, exact.body.analysisSessionId);
    assert.equal(exact.payload.analysis.grounding.customerId, targetCustomerId);
    assert.equal(exact.payload.analysis.grounding.businessPackId, targetBusinessPackId);
    assert.equal(exact.payload.analysis.summary, exactInput);
    assert.equal(exact.payload.analysis.primaryIntent, "quality_concern");
    assert.equal(exact.payload.analysis.grounding.domain, "generic_sales");
    assert.deepEqual(exact.payload.analysis.recommendedArsenalIds, []);
    assert.match(exact.payload.record.actionTaken, new RegExp(`analysis-session:${exact.body.analysisSessionId}$`));

    const forbidden = /CNAS|CMA|认证|认可流程|投入|费用依据|申请范围|业务目标|投入边界/;
    const unsupportedCommitment = /今天|明天|下午前|24\s*小时内|已经(?:安排|暂停|确认继续交付)|一定(?:解决|赔付)|保证(?:交付|解决)/;
    for (const mode of ["简短", "标准", "详细"]) {
      await page.getByRole("button", { name: mode, exact: true }).click();
      const reply = await page.getByRole("textbox", { name: "编辑回复", exact: true }).inputValue();
      assert.match(reply, /品质稳定性|色差|交付不稳定/);
      assert.doesNotMatch(reply, forbidden);
      assert.doesNotMatch(reply, unsupportedCommitment);
      const updatePromise = page.waitForResponse(response => response.url().endsWith("/api/battle/record") && response.request().method() === "PATCH");
      await page.getByRole("button", { name: "复制回复", exact: true }).click();
      assert.equal((await updatePromise).status(), 200);
      report.clips[mode] = await page.evaluate(() => navigator.clipboard.readText());
      assert.equal(report.clips[mode], reply);
    }
    const bestSection = page.locator(".advisor-recommended-materials");
    assert.equal(await bestSection.locator("h3").count(), 0);
    assert.match(await bestSection.innerText(), /本次暂无合适资料/);
    report.bestMaterial = "本次暂无合适资料";
    const moreSection = page.locator(".advisor-more-materials");
    await moreSection.locator("summary").click();
    report.moreMaterials = await moreSection.locator("h3").allTextContents();
    assert.deepEqual(report.moreMaterials, []);
    report.nextStep = await page.locator(".advisor-next-action").innerText();
    assert.equal(report.nextStep, "先收集涉及的材料和问题批次、发生时间与范围、现场照片、对照样板、使用环境及当时的交付情况；资料收到后逐项核对，区分已知情况与待确认事项；核对清楚后向客户确认原因判断、处理建议及后续风险控制方式。");
    assert.doesNotMatch(report.nextStep, forbidden);
    assert.doesNotMatch(report.nextStep, unsupportedCommitment);

    const sameSessionRecords = await prisma.battleRecord.findMany({ where: { customerId: targetCustomerId, actionTaken: { contains: `analysis-session:${exact.body.analysisSessionId}` } } });
    assert.equal(sameSessionRecords.length, 1, "mode switches and copies must update one record");
    assert.equal(sameSessionRecords[0].id, exact.payload.record.id);

    await page.getByRole("link", { name: "跟进记录", exact: true }).click();
    await page.waitForURL(url => url.pathname.endsWith("/action-log"));
    const recordRow = page.locator(".action-log-record-row").first();
    const defaultText = await recordRow.innerText();
    assert.match(defaultText, /事项摘要|客户当前关注|本次处理|下一步|跟进状态/);
    assert.doesNotMatch(defaultText, forbidden);
    assert.doesNotMatch(defaultText, unsupportedCommitment);
    await recordRow.getByRole("button", { name: "查看详情", exact: true }).click();
    const detailText = await recordRow.innerText();
    assert.match(detailText, new RegExp(exactInput.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.doesNotMatch(detailText, forbidden);
    assert.doesNotMatch(detailText, unsupportedCommitment);
    report.record = { id: sameSessionRecords[0].id, defaultText, detailText };

    await page.getByRole("link", { name: "智能回复", exact: true }).click();
    await page.waitForURL(url => url.pathname.endsWith("/advisor"));
    await page.getByRole("combobox", { name: "切换当前客户", exact: true }).selectOption(salesCustomerId);
    await page.waitForURL(url => url.searchParams.get("customerId") === salesCustomerId);
    assert.equal(await page.getByRole("heading", { name: "建议回复", exact: true }).count(), 0, "switching back to customer A must clear customer B analysis");
    await page.getByRole("combobox", { name: "切换当前客户", exact: true }).selectOption(targetCustomerId);
    await page.waitForURL(url => url.searchParams.get("customerId") === targetCustomerId);
    assert.equal(await page.getByRole("heading", { name: "建议回复", exact: true }).count(), 0, "A-B-A-B switching must not restore a stale analysis");
    assert.doesNotMatch(await page.getByRole("textbox", { name: "粘贴客户原话", exact: true }).inputValue(), /报价比另一家高/);
    const changedInput = `【${marker}-changed】请问这次交付不稳定需要先核对什么？`;
    await page.getByRole("textbox", { name: "粘贴客户原话", exact: true }).fill(changedInput);
    assert.equal(await page.getByRole("heading", { name: "建议回复", exact: true }).count(), 0, "editing the input must invalidate the previous analysis immediately");

    const oldMessage = `【${marker}-old】请问CNAS认可流程需要多久？`;
    const latestMessage = `【${marker}-latest】${exactInput}`;
    await page.route("**/api/battle/analyze", async route => {
      const body = route.request().postDataJSON();
      if (body.communication === oldMessage) await new Promise(resolve => setTimeout(resolve, 1_200));
      await route.continue();
    });
    const input = page.getByRole("textbox", { name: "粘贴客户原话", exact: true });
    await input.fill(oldMessage);
    await page.getByRole("button", { name: /开始分析|重新分析/, exact: true }).click();
    await input.fill(latestMessage);
    await page.getByRole("button", { name: /开始分析|重新分析/, exact: true }).waitFor();
    await page.getByRole("button", { name: /开始分析|重新分析/, exact: true }).click();
    await page.getByRole("heading", { name: "建议回复", exact: true }).waitFor();
    await page.waitForTimeout(1_600);
    const latestReply = await page.getByRole("textbox", { name: "编辑回复", exact: true }).inputValue();
    assert.match(latestReply, /品质稳定性|色差|交付不稳定/);
    assert.doesNotMatch(latestReply, forbidden);
    assert.equal(await input.inputValue(), latestMessage);
    report.outOfOrderBlocked = true;

    for (const width of [390, 430, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      report.widths[width] = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      assert.equal(report.widths[width], true);
    }
    console.log(JSON.stringify({ status: "CURRENT_TURN_BINDING_BROWSER_PASS", ...report }, null, 2));
  } finally {
    if (browser) await browser.close();
    const created = await prisma.battleRecord.findMany({ where: { id: { notIn: [...originalRecordIds] }, OR: [{ originalCommunication: { contains: marker } }, { originalCommunication: exactInput }] }, select: { id: true } });
    if (created.length) await prisma.battleRecord.deleteMany({ where: { id: { in: created.map(item => item.id) } } });
    await prisma.customer.update({ where: { id: targetCustomerId }, data: {
      lastCommunication: originalCustomer.lastCommunication, nextAction: originalCustomer.nextAction, nextFollowUpAt: originalCustomer.nextFollowUpAt
    } });
    const residual = await prisma.battleRecord.count({ where: { originalCommunication: { contains: marker } } });
    assert.equal(residual, 0);
    console.log(JSON.stringify({ status: "CURRENT_TURN_BINDING_FIXTURE_CLEANUP", deletedRecordIds: created.map(item => item.id), residual, customerRestored: true }));
    await prisma.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
