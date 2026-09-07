const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { chromium } = require("playwright");

const prisma = new PrismaClient();
const baseUrl = `http://127.0.0.1:${process.env.BROWSER_ACCEPTANCE_PORT || "3216"}`;
const customerId = "sales-lead-001";
const marker = `copy-natural-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
const cases = [
  { name: "报价", message: `【${marker}-报价】你们报价比另一家高，为什么？我们自己备料是否更划算，请比较同规格整单成本。` },
  { name: "品质", message: `【${marker}-品质】连续多个批次的白蜡木柜门已经出现色差和轻微开裂，影响实际交付，我们需要看你们怎么控制后续批次的品质稳定性。` },
  { name: "样品首单", message: `【${marker}-样品首单】这是首次合作，下单前请先把样品与首批订单需要确认的项目发来，我们核对后再决定。` },
  { name: "交期", message: `【${marker}-交期】什么时候可以交货？这个订单能否加急？请确认最快排期。` },
  { name: "观望", message: `【${marker}-观望】我们正在评估是否合作，请把样品与首批订单复核表发来看看，资料看完再决定。` }
];

async function settle(page) {
  await page.waitForLoadState("load");
  await page.waitForTimeout(350);
}

async function main() {
  assert.match(process.env.DATABASE_URL || "", /^postgresql:\/\/[^@]*@?127\.0\.0\.1:55434\/marketclaw_main_aligned_qa_acceptance/);
  const originalCustomer = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
  const originalRecordIds = new Set((await prisma.battleRecord.findMany({ select: { id: true } })).map(record => record.id));
  let browser;
  const output = [];
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    await page.goto(`${baseUrl}/login`, { waitUntil: "load" });
    await page.getByRole("button", { name: "进入销售测试", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/");
    await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=${encodeURIComponent(originalCustomer.businessPackId)}&customerId=${customerId}&context=manual`, { waitUntil: "load" });
    await settle(page);
    for (const testCase of cases) {
      const input = page.getByRole("textbox", { name: "粘贴客户原话", exact: true });
      await input.fill(testCase.message);
      const responsePromise = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().method() === "POST");
      await page.getByRole("button", { name: "开始分析", exact: true }).click();
      const response = await responsePromise;
      const responseText = await response.text();
      assert.equal(response.status(), 200, responseText);
      const responseBody = JSON.parse(responseText);
      await page.waitForTimeout(500);
      await page.getByRole("heading", { name: "最佳推荐资料", exact: true }).waitFor();
      const bestSection = page.locator(".advisor-recommended-materials");
      const bestTitles = await bestSection.locator("h3").allTextContents();
      assert.equal(bestTitles.length, 1, `${testCase.name}场景必须只显示一份最佳资料；分析推荐=${JSON.stringify(responseBody.analysis?.recommendedArsenalIds || [])}`);
      const bestButton = bestSection.getByRole("button", { name: "复制给客户", exact: true });
      await bestButton.click();
      const bestClipboard = await page.evaluate(() => navigator.clipboard.readText());
      assert.match(bestClipboard, /您/);
      assert.doesNotMatch(bestClipboard, /本次关注的处理已明确|内部分析|销售判断|匹配分|realNeed|businessPackId|sales-lead-/i);
      const more = page.locator(".advisor-more-materials");
      assert.equal(await more.evaluate(element => element.open), false);
      await more.locator("summary").click();
      const moreTitles = await more.locator("h3").allTextContents();
      const moreClipboards = [];
      for (const button of await more.getByRole("button", { name: "复制给客户", exact: true }).all()) {
        await button.click();
        const clipboard = await page.evaluate(() => navigator.clipboard.readText());
        assert.match(clipboard, /您/);
        assert.doesNotMatch(clipboard, /本次关注的处理已明确|内部分析|销售判断|匹配分|realNeed|businessPackId|sales-lead-/i);
        moreClipboards.push(clipboard);
      }
      if (testCase.name === "报价") assert.equal(bestTitles[0], "自备料与供料整单成本对比表");
      if (testCase.name === "品质") {
        assert.equal(bestTitles[0], "批次品质与色差控制说明");
        assert.ok(moreTitles.includes("样品与首批订单复核表"));
        assert.doesNotMatch(`${bestTitles.join(" ")} ${moreTitles.join(" ")}`, /价格|报价|CNAS|CMA/);
      }
      if (testCase.name === "样品首单") assert.equal(bestTitles[0], "样品与首批订单复核表");
      if (testCase.name === "交期") assert.equal(bestTitles[0], "急单排期确认清单", `分析推荐=${JSON.stringify(responseBody.analysis?.recommendedArsenalIds || [])}`);
      if (testCase.name === "观望") assert.equal(bestTitles[0], "样品与首批订单复核表");
      output.push({ scenario: testCase.name, customerMessage: testCase.message, analysisRecommendedIds: responseBody.analysis?.recommendedArsenalIds || [], bestTitle: bestTitles[0], bestClipboard, moreTitles, moreClipboards });
      assert.equal(await prisma.battleRecord.count({ where: { customerId, originalCommunication: testCase.message } }), 1);
    }
    assert.ok(output.some(item => item.moreClipboards.length > 0), "至少一个场景必须验证更多资料可独立复制");
    console.log(JSON.stringify({ status: "RECOMMENDATION_COPYWRITING_BROWSER_PASS", scenarios: output }, null, 2));
  } finally {
    if (browser) await browser.close();
    const created = await prisma.battleRecord.findMany({ where: { id: { notIn: [...originalRecordIds] }, originalCommunication: { contains: marker } }, select: { id: true } });
    await prisma.battleRecord.deleteMany({ where: { id: { in: created.map(record => record.id) } } });
    await prisma.customer.update({ where: { id: customerId }, data: {
      lastCommunication: originalCustomer.lastCommunication, coreNeed: originalCustomer.coreNeed, risk: originalCustomer.risk,
      nextAction: originalCustomer.nextAction, nextFollowUpAt: originalCustomer.nextFollowUpAt
    } });
    const residual = await prisma.battleRecord.count({ where: { originalCommunication: { contains: marker } } });
    const restored = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
    assert.equal(residual, 0);
    for (const field of ["lastCommunication", "coreNeed", "risk", "nextAction", "nextFollowUpAt"]) assert.deepEqual(restored[field], originalCustomer[field]);
    console.log(JSON.stringify({ status: "RECOMMENDATION_COPYWRITING_FIXTURE_CLEANUP", deletedRecordIds: created.map(record => record.id), residual, customerRestored: true }));
    await prisma.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
