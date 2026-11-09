const assert = require("node:assert/strict");
const { chromium } = require("playwright");

assert.notEqual(process.env.NODE_ENV, "production", "WeCom toolbar browser acceptance is forbidden in production");

const baseUrl = process.env.MARKETCLAW_BROWSER_BASE_URL || "http://127.0.0.1:3216";
const expected = [["MarketClaw", "https://market.zhengmu.cn/wecom?target=reply"]];

async function waitForReactInteraction(locator) {
  await locator.waitFor();
  await locator.evaluate(element => new Promise(resolve => {
    function ready() {
      if (Object.keys(element).some(key => key.startsWith("__reactProps"))) resolve(true);
      else requestAnimationFrame(ready);
    }
    ready();
  }));
}

async function verifyViewport(browser, viewport) {
  const context = await browser.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  const auth = await page.request.post(`${baseUrl}/api/auth/test-session`, { data: { identity: "test-admin" } });
  assert.equal(auth.status(), 200, "local test administrator session must be available");
  await page.goto(`${baseUrl}/admin/wecom-toolbar`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "企业微信连接", exact: true }).waitFor();
  await page.getByText("统一入口已生成", { exact: true }).waitFor();

  const cards = page.locator('.admin-toolbar-list > [role="listitem"]');
  assert.equal(await cards.count(), 1);
  assert.equal(await page.getByRole("button", { name: "一键复制统一入口配置", exact: true }).count(), 1);
  for (let index = 0; index < expected.length; index += 1) {
    const [name, url] = expected[index];
    const card = cards.nth(index);
    assert.equal((await card.locator("strong").textContent()).trim(), name);
    assert.equal((await card.locator("code").textContent()).trim(), url);
    const button = card.getByRole("button", { name: "一键复制统一入口配置", exact: true });
    await waitForReactInteraction(button);
    await button.click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${name} = ${url}`);
    assert.equal(await page.getByRole("status").textContent(), "已复制 MarketClaw 名称和完整 URL。");
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    await verifyViewport(browser, { width: 1440, height: 1000 });
    await verifyViewport(browser, { width: 320, height: 780 });
    console.log("WECOM_TOOLBAR_CONFIGURATION_BROWSER=PASS");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
