const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { chromium } = require("playwright");

// Exercise the existing local application; never seed or reset business fixtures.
const baseUrl = `http://127.0.0.1:${process.env.BROWSER_ACCEPTANCE_PORT || "3216"}`;
const artifactDir = path.resolve(process.env.BROWSER_ACCEPTANCE_ARTIFACT_DIR || path.join(process.env.TEMP || root, "marketclaw-main-aligned-browser-smoke"));
const ids = ["sales-lead-001", "sales-lead-002"];
const marker = `本地验收-browser-${Date.now()}`;
const messages = [
  `【${marker}-A】你们报价比另一家高，为什么？我们自己备料是否更划算，请比较同规格整单成本。`,
  `【${marker}-B】连续多个批次的白蜡木柜门已经出现色差和轻微开裂，影响实际交付。下一步如何处理，需要提供什么资料？`
];
const nav = ["智能回复", "参谋部", "武器库", "跟进记录"];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function settleClient(page) {
  await page.waitForLoadState("load");
  await page.waitForTimeout(500);
}
async function until(check, description) {
  for (let i = 0; i < 60; i++) { if (await check()) return; await delay(250); }
  throw new Error(description);
}
async function main() {
  const databaseUrl = new URL(process.env.DATABASE_URL || "");
  assert.equal(databaseUrl.hostname, "127.0.0.1");
  assert.equal(databaseUrl.port, "55434");
  assert.equal(databaseUrl.pathname, "/marketclaw_main_aligned_qa_acceptance");
  const prisma = new PrismaClient();
  const customers = await prisma.customer.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" } });
  assert.equal(customers.length, 2, "local A/B fixtures must already exist");
  const originalRecords = await prisma.battleRecord.findMany({ orderBy: { id: "asc" } });
  const originalCustomers = await prisma.customer.findMany({ orderBy: { id: "asc" } });
  const originalIds = new Set(originalRecords.map(row => row.id));
  fs.mkdirSync(artifactDir, { recursive: true });
  fs.writeFileSync(path.join(artifactDir, "before.json"), JSON.stringify({ marker, customers, recordIds: [...originalIds] }, null, 2));
  let browser;
  const report = { marker, clips: [], screenshots: [], passed: false, cleaned: false };
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    page.setDefaultNavigationTimeout(60000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`${baseUrl}/login`, { waitUntil: "load" });
    await settleClient(page);
    await page.getByRole("button", { name: "进入管理员测试", exact: true }).click();
    await page.getByRole("link", { name: "管理", exact: true }).click();
    await settleClient(page);
    await page.getByRole("heading", { name: "企业概览", exact: true }).waitFor();
    await page.getByRole("button", { name: "退出登录", exact: true }).click();
    await page.getByRole("button", { name: "进入销售测试", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/");
    await page.goto(`${baseUrl}/admin`, { waitUntil: "load" });
    await settleClient(page);
    await page.getByRole("alert").getByText("请使用企业管理员账号访问管理后台。", { exact: true }).waitFor();
    await page.goto(baseUrl, { waitUntil: "load" });
    await settleClient(page);
    const entrySelect = page.getByRole("combobox", { name: "选择当前客户" });
    await entrySelect.waitFor();
    await entrySelect.selectOption(ids[0]);
    await page.waitForURL(url => url.searchParams.get("customerId") === ids[0]);
    for (let index = 0; index < ids.length; index++) {
      const id = ids[index];
      if (index) await page.getByRole("combobox", { name: "切换当前客户" }).selectOption(id);
      await page.getByRole("link", { name: "智能回复", exact: true }).click();
      await settleClient(page);
      assert.deepEqual(await page.locator(".customer-context-links a").allTextContents(), nav);
      const input = page.getByRole("textbox", { name: "粘贴客户原话", exact: true });
      await input.click();
      await input.press("ControlOrMeta+A");
      await input.press("Backspace");
      await until(async () => await input.inputValue() === "", "input must be cleared before typing");
      await page.keyboard.insertText(messages[index]);
      assert.equal(await input.inputValue(), messages[index]);
      await page.locator('[data-testid="advisor-generation-state"][data-state="dirty"]').waitFor();
      const analyzed = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().method() === "POST");
      await page.getByRole("button", { name: "开始分析", exact: true }).click();
      const response = await analyzed;
      assert.equal(response.status(), 200, await response.text());
      const payload = await response.json();
      assert.equal(payload.record.customerId, id);
      assert.equal(payload.record.originalCommunication, messages[index]);
      assert.ok(await prisma.battleRecord.findUnique({ where: { id: payload.record.id } }));
      console.log(`analyzed ${id}`);
      await page.getByRole("button", { name: "复制回复", exact: true }).waitFor();
      await until(async () => (await prisma.battleRecord.count({ where: { customerId: id, originalCommunication: messages[index] } })) === 1, "analysis must create one record");
      const analysisRecord = await prisma.battleRecord.findFirst({ where: { customerId: id, originalCommunication: messages[index] } });
      assert.deepEqual(await page.locator("h2").allTextContents(), ["粘贴客户原话", "建议回复", "最佳推荐资料", "下一步怎么做"]);
      assert.equal(await page.locator(".advisor-more-materials").evaluate(element => element.open), false);
      assert.equal(await page.locator(".advisor-evidence").evaluate(element => element.open), false);
      const replies = [];
      for (const mode of ["简短", "标准", "详细"]) {
        await page.getByRole("button", { name: mode, exact: true }).click();
        const reply = await page.getByRole("textbox", { name: "编辑回复", exact: true }).inputValue();
        assert.ok(reply.includes(index ? "李经理" : "周经理"));
        assert.doesNotMatch(reply, /CNAS|CMA|客户当前状态|businessPackId|sales-lead-/);
        if (index) {
          assert.doesNotMatch(reply, /客户|该客户|对方/, "customer-facing replies must address the recipient directly");
          assert.doesNotMatch(reply, /今天|明天|下午前|24小时内|尽快/, "quality replies must not invent a response deadline");
          assert.doesNotMatch(reply, /确认哪些批次需要暂停使用|哪些可以继续交付|承担责任|负责赔付|保证赔偿|确定处理结果/, "quality replies must not decide operational outcomes before verification");
        }
        await page.getByRole("button", { name: "复制回复", exact: true }).click();
        const clipboard = await page.evaluate(() => navigator.clipboard.readText());
        assert.equal(clipboard, reply);
        replies.push(reply); report.clips.push({ id, mode, clipboard });
      }
      assert.equal(new Set(replies).size, 3);
      const materialSection = page.locator(".advisor-recommended-materials");
      const materialTitles = await materialSection.locator("h3").allTextContents();
      assert.ok(materialTitles.length <= 1, "best material area must contain at most one item");
      if (index === 0) assert.deepEqual(materialTitles, ["自备料与供料整单成本对比表"]);
      else {
        assert.deepEqual(materialTitles, ["批次品质与色差控制说明"]);
        assert.doesNotMatch(materialTitles.join(" "), /价格|报价|CNAS|CMA/);
      }
      if (!materialTitles.length) await page.getByText("本次暂无合适资料", { exact: true }).waitFor();
      const bestMaterialButton = materialSection.getByRole("button", { name: "复制给客户", exact: true });
      if (await bestMaterialButton.count()) {
        await bestMaterialButton.click();
        const clipboard = await page.evaluate(() => navigator.clipboard.readText());
        assert.match(clipboard, /您/); assert.doesNotMatch(clipboard, /内部分析|sales-lead-/);
        if (index) assert.doesNotMatch(clipboard, /报价|价格|CNAS|CMA/);
        report.clips.push({ id, mode: "best-material", clipboard });
        await bestMaterialButton.click();
      }
      const moreMaterials = page.locator(".advisor-more-materials");
      await moreMaterials.locator("summary").click();
      assert.equal(await moreMaterials.evaluate(element => element.open), true);
      const moreTitles = await moreMaterials.locator("h3").allTextContents();
      if (index) {
        assert.ok(moreTitles.length >= 1, "quality flow must expose at least one additional relevant material");
        assert.ok(moreTitles.includes("样品与首批订单复核表"));
        assert.ok(moreTitles.every(title => /品质|色差|样品|交付|排期/.test(title)));
        assert.doesNotMatch(moreTitles.join(" "), /价格|报价|CNAS|CMA/);
      }
      for (const button of await moreMaterials.getByRole("button", { name: "复制给客户", exact: true }).all()) {
        await button.click();
        const clipboard = await page.evaluate(() => navigator.clipboard.readText());
        assert.match(clipboard, /您/); assert.doesNotMatch(clipboard, /内部分析|sales-lead-/);
        if (index) assert.doesNotMatch(clipboard, /报价|价格|CNAS|CMA/);
        report.clips.push({ id, mode: "more-material", clipboard });
      }
      await until(async () => (await prisma.battleRecord.findUnique({ where: { id: analysisRecord.id } })).finalReply === replies[2], "reply selection must update the same record");
      assert.equal(await prisma.battleRecord.count({ where: { customerId: id, originalCommunication: messages[index] } }), 1);
      for (const width of [390, 430, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const target = path.join(artifactDir, `${id}-${width}.png`);
        await page.screenshot({ path: target, fullPage: true }); report.screenshots.push(target);
      }
      await page.getByRole("link", { name: "参谋部", exact: true }).click();
      await settleClient(page);
      await page.getByRole("heading", { name: "最新销售判断", exact: true }).waitFor();
      assert.equal(await page.getByRole("textbox", { name: "客户现状", exact: true }).count(), 0);
      await page.getByRole("button", { name: "编辑客户情况", exact: true }).click();
      const saved = `【${marker}-save-${index}】已确认客户情况`;
      const factsInput = page.getByRole("textbox", { name: "客户现状", exact: true });
      await factsInput.click();
      await factsInput.press("ControlOrMeta+A");
      await factsInput.press("Backspace");
      assert.equal(await factsInput.inputValue(), "");
      await page.keyboard.insertText(saved);
      assert.equal(await factsInput.inputValue(), saved);
      await page.getByRole("button", { name: "保存客户情况", exact: true }).click();
      await page.getByRole("button", { name: "编辑客户情况", exact: true }).waitFor();
      await page.getByRole("link", { name: "跟进记录", exact: true }).click();
      await settleClient(page);
      const latestItem = page.locator(".action-log-record-row").first();
      const defaultItemText = await latestItem.innerText();
      for (const label of ["客户", "事项摘要", "客户当前关注", "本次处理", "下一步", "跟进状态"]) assert.match(defaultItemText, new RegExp(label));
      assert.doesNotMatch(defaultItemText, /客户原话|最终复制的回复/);
      await page.getByRole("button", { name: "查看详情", exact: true }).first().click();
      await page.getByRole("button", { name: "收起详情", exact: true }).waitFor();
      const expandedItemText = await latestItem.innerText();
      assert.match(expandedItemText, /客户原话/);
      assert.match(expandedItemText, /最终复制的回复/);
      assert.match(expandedItemText, /已复制资料/);
      assert.match(expandedItemText, new RegExp(marker));
      await page.getByRole("link", { name: "参谋部", exact: true }).click();
      await settleClient(page);
      await page.getByText(saved, { exact: true }).waitFor();
      await page.getByRole("link", { name: "武器库", exact: true }).click();
      await settleClient(page);
      assert.doesNotMatch(await page.locator("main").innerText(), /客户沙盘|作战记录/);
    }
    await page.getByRole("combobox", { name: "切换当前客户" }).selectOption(ids[0]);
    await page.getByRole("link", { name: "参谋部", exact: true }).click();
    await settleClient(page);
    await page.getByText(`【${marker}-save-0】已确认客户情况`, { exact: true }).waitFor();
    assert.doesNotMatch(await page.locator("main").innerText(), /本地验收-browser-\d+-save-1/);
    assert.ok(report.clips.some(item => item.mode === "more-material"), "at least one additional material must be copied");
    assert.deepEqual(errors, []);
    report.passed = true;
  } finally {
    if (browser) await browser.close();
    const added = (await prisma.battleRecord.findMany({ where: { customerId: { in: ids } } })).filter(row => !originalIds.has(row.id));
    assert.ok(added.every(row => row.originalCommunication.includes(marker)), "refuse to delete unknown concurrent records");
    await prisma.$transaction(async tx => {
      await tx.battleRecord.deleteMany({ where: { id: { in: added.map(row => row.id) }, customerId: { in: ids }, originalCommunication: { contains: marker } } });
      for (const row of customers) await tx.customer.update({ where: { id: row.id }, data: { lastCommunication: row.lastCommunication, coreNeed: row.coreNeed, risk: row.risk, nextAction: row.nextAction, nextFollowUpAt: row.nextFollowUpAt } });
    });
    assert.deepEqual(await prisma.customer.findMany({ orderBy: { id: "asc" } }), originalCustomers);
    assert.deepEqual(await prisma.battleRecord.findMany({ orderBy: { id: "asc" } }), originalRecords);
    report.cleaned = true;
    fs.writeFileSync(path.join(artifactDir, "result.json"), JSON.stringify(report, null, 2));
    await prisma.$disconnect();
  }
  console.log(JSON.stringify(report, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
