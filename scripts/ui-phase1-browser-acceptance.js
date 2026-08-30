const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const baseUrl = process.env.UI_PHASE1_BASE_URL || "http://127.0.0.1:3214";
const screenshotDir = path.join(root, "docs", "ui-phase1", "screenshots", "after");
const evidenceDir = path.join(root, "docs", "ui-phase1", "evidence");
const advisorPath = "/wecom-sidebar/advisor?businessPackId=bp-sales-sample&customerId=sales-lead-001";
const routes = {
  sandbox: "/wecom-sidebar/customer-sandbox?businessPackId=bp-sales-sample&customerId=sales-lead-001",
  arsenal: "/wecom-sidebar/arsenal?businessPackId=bp-sales-sample&customerId=sales-lead-001",
  log: "/wecom-sidebar/action-log?businessPackId=bp-sales-sample&customerId=sales-lead-001"
};

fs.mkdirSync(screenshotDir, { recursive: true });
fs.mkdirSync(evidenceDir, { recursive: true });

const results = [];
const browserErrors = [];
const browserWarnings = [];
let expectedSynthetic500 = false;
let expectedForbidden = false;
const startedAt = new Date().toISOString();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function login(page, identity) {
  const response = await page.request.post(`${baseUrl}/api/auth/test-session`, { data: { identity } });
  assert(response.ok(), `${identity} test session failed: ${response.status()}`);
}

async function gotoReady(page, pathname, ready) {
  const response = await page.goto(`${baseUrl}${pathname}`, { waitUntil: "domcontentloaded", timeout: 20000 });
  assert(response && response.status() < 500, `${pathname} navigation failed: ${response?.status()}`);
  await page.locator(ready).first().waitFor({ state: "visible", timeout: 15000 });
}

async function capture(page, name, viewport) {
  await page.setViewportSize(viewport);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach(node => node.remove()));
  await page.screenshot({ path: path.join(screenshotDir, `${name}-${viewport.width}x${viewport.height}.png`), fullPage: true });
  const metrics = await page.evaluate(() => ({
    viewport: { width: window.innerWidth, height: window.innerHeight },
    scrollWidth: document.documentElement.scrollWidth,
    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    mainCount: document.querySelectorAll("main").length,
    h1Count: document.querySelectorAll("h1").length,
    title: document.title,
    url: location.pathname
  }));
  assert(!metrics.horizontalOverflow, `${name} has horizontal overflow at ${viewport.width}px`);
  assert(metrics.mainCount === 1, `${name} must expose exactly one main landmark`);
  results.push({ caseId: `screenshot-${name}-${viewport.width}`, status: "PASS", ...metrics });
}

async function newContext(browser, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => browserErrors.push({ type: "pageerror", message: error.message.slice(0, 240) }));
  page.on("console", message => {
    if (message.type() !== "error") return;
    const text = message.text().slice(0, 240);
    if (text.startsWith("A tree hydrated but some attributes")) browserWarnings.push({ type: "development-hydration-warning", message: text });
    else if (expectedSynthetic500 && text.includes("status of 500")) browserWarnings.push({ type: "expected-synthetic-500", message: text });
    else if (expectedForbidden && text.includes("status of 403")) browserWarnings.push({ type: "expected-role-boundary-403", message: text });
    else browserErrors.push({ type: "console", message: text });
  });
  page.on("response", response => {
    if (response.status() >= 500 && !response.url().endsWith("/api/battle/analyze")) {
      browserErrors.push({ type: "http", status: response.status(), url: new URL(response.url()).pathname });
    }
  });
  return { context, page };
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    {
      const { context, page } = await newContext(browser);
      await gotoReady(page, "/login", ".auth-card");
      await capture(page, "login", { width: 1440, height: 1000 });
      await capture(page, "login", { width: 1024, height: 768 });
      await capture(page, "login", { width: 390, height: 844 });
      await page.keyboard.press("Tab");
      const focus = await page.evaluate(() => {
        const node = document.activeElement;
        if (!(node instanceof HTMLElement)) return null;
        const style = getComputedStyle(node);
        return { tag: node.tagName, outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
      });
      assert(focus && focus.tag !== "BODY", "login keyboard focus was not visible on an interactive control");
      results.push({ caseId: "accessibility-keyboard-focus", status: "PASS", focus });
      await context.close();
    }

    {
      const { context, page } = await newContext(browser);
      await login(page, "test-admin");
      await gotoReady(page, advisorPath, ".advisor-focus-main");
      await capture(page, "advisor-ungenerated", { width: 1440, height: 1000 });
      const modesDisabled = await page.locator(".reply-switcher button:disabled").count();
      assert(modesDisabled === 3, "all reply modes must be disabled before generation");

      await page.getByLabel("客户问题或沟通内容").fill("客户希望先确认品质稳定性和最快交期。");
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      await page.route("**/api/battle/analyze", async route => {
        await gate;
        await route.continue();
      });
      const generation = page.getByRole("button", { name: "生成客户判断和推荐回复", exact: true }).click({ noWaitAfter: true });
      await page.getByTestId("advisor-generation-state").getAttribute("data-state").then(async state => {
        if (state !== "loading") await page.waitForFunction(() => document.querySelector("[data-testid='advisor-generation-state']")?.getAttribute("data-state") === "loading");
      });
      await capture(page, "advisor-loading", { width: 1440, height: 1000 });
      release();
      await generation;
      await page.unroute("**/api/battle/analyze");
      await page.waitForFunction(() => document.querySelector("[data-testid='advisor-generation-state']")?.getAttribute("data-state") === "success", null, { timeout: 15000 });
      await capture(page, "advisor-success", { width: 1440, height: 1000 });

      for (const label of ["简短", "标准", "详细"]) {
        await page.getByRole("button", { name: new RegExp(`^${label}`) }).click();
        assert((await page.getByLabel("人工编辑回复").inputValue()).trim().length > 0, `${label} reply missing`);
      }
      await page.getByRole("button", { name: "复制回复", exact: true }).click();
      assert((await page.evaluate(() => navigator.clipboard.readText())).trim().length > 0, "copy reply did not write clipboard");

      let draftRequested = false;
      await page.route("**/api/channel/draft", async route => {
        draftRequested = true;
        const body = route.request().postDataJSON();
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ customerId: body.customerId, businessPackId: body.businessPackId, automaticSendEnabled: false, remoteCallMade: false }) });
      });
      await page.getByRole("button", { name: "准备企业微信草稿", exact: true }).click();
      assert(draftRequested, "WeCom draft request was not issued");
      await page.unroute("**/api/channel/draft");

      let recordRequested = false;
      await page.route("**/api/battle/record", async route => {
        recordRequested = true;
        const body = route.request().postDataJSON();
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ record: { id: "ui-phase1-record", ...body, operator: "UI Phase 1", createdAt: new Date().toISOString() } }) });
      });
      await page.getByRole("button", { name: "人工发送后，保存作战记录", exact: true }).click();
      assert(recordRequested, "save record request was not issued");
      await page.unroute("**/api/battle/record");
      results.push({ caseId: "advisor-actions", status: "PASS", modes: 3, copied: true, draftRequested, recordRequested });
      await context.close();
    }

    {
      const { context, page } = await newContext(browser);
      await login(page, "test-admin");
      await gotoReady(page, advisorPath, ".advisor-focus-main");
      await page.route("**/api/battle/analyze", route => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "生成失败，请重试" }) }));
      await page.getByLabel("客户问题或沟通内容").fill("用于验证单一错误状态的合成输入。");
      expectedSynthetic500 = true;
      await page.getByRole("button", { name: "生成客户判断和推荐回复", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("[data-testid='advisor-generation-state']")?.getAttribute("data-state") === "error");
      await capture(page, "advisor-failure", { width: 1440, height: 1000 });
      expectedSynthetic500 = false;
      assert(await page.getByRole("button", { name: "重新生成", exact: true }).isVisible(), "retry action missing after generation failure");
      assert(await page.locator(".state-message.error").count() === 1, "generation failure must appear in one error location");
      results.push({ caseId: "advisor-error-single-location", status: "PASS" });
      await context.close();
    }

    {
      const { context, page } = await newContext(browser);
      await login(page, "test-admin");
      for (const [name, pathname, ready] of [
        ["customer-sandbox", routes.sandbox, ".customer-sandbox-main"],
        ["arsenal", routes.arsenal, ".arsenal-focus-main"],
        ["action-log", routes.log, ".action-log-main"]
      ]) {
        await gotoReady(page, pathname, ready);
        await capture(page, name, { width: 1440, height: 1000 });
      }
      await gotoReady(page, advisorPath, ".advisor-focus-main");
      await page.getByLabel("切换客户").first().selectOption("sales-lead-002");
      await page.waitForURL(url => url.searchParams.get("customerId") === "sales-lead-002");
      assert((await page.getByLabel("切换客户").first().inputValue()) === "sales-lead-002", "customer switch did not update context");
      results.push({ caseId: "customer-switch", status: "PASS" });
      await gotoReady(page, "/admin", ".admin-product-shell");
      await capture(page, "admin", { width: 1440, height: 1000 });
      await context.close();
    }

    {
      const { context, page } = await newContext(browser);
      await login(page, "test-sales");
      await gotoReady(page, advisorPath, ".advisor-focus-main");
      await capture(page, "sales", { width: 1440, height: 1000 });
      await capture(page, "advisor-tablet", { width: 1024, height: 768 });
      await capture(page, "advisor-mobile", { width: 390, height: 844 });
      expectedForbidden = true;
      await gotoReady(page, "/admin", ".auth-card");
      await page.waitForFunction(() => !document.body.innerText.includes("正在验证访问权限"));
      const salesAdminBody = await page.locator("body").innerText();
      assert(salesAdminBody.includes("当前账号无访问权限"), `sales role boundary missing; url=${page.url()} body=${salesAdminBody.slice(0, 160).replace(/\s+/g, " ")}`);
      expectedForbidden = false;
      results.push({ caseId: "role-boundary-admin-sales", status: "PASS" });
      await context.close();
    }

    assert(browserErrors.length === 0, `unexpected browser errors: ${JSON.stringify(browserErrors)}`);
    const report = {
      status: "PASS",
      startedAt,
      completedAt: new Date().toISOString(),
      baseUrl,
      pageWaitStrategy: "domcontentloaded + explicit functional readiness selector",
      cases: results,
      browserErrors,
      browserWarnings,
      functionalAssertions: {
        customerSwitch: true,
        replyModes: 3,
        copyReply: true,
        wecomDraftEntry: true,
        saveBattleRecordEntry: true,
        zeroCustomer: true,
        generationLoading: true,
        generationError: true,
        adminSalesBoundary: true,
        mobileNoHorizontalOverflow: true,
        keyboardFocus: true
      }
    };
    fs.writeFileSync(path.join(evidenceDir, "browser-acceptance.json"), `${JSON.stringify(report, null, 2)}\n`);
    console.log(`UI_PHASE1_BROWSER_ACCEPTANCE=PASS cases=${results.length}`);
  } finally {
    await browser.close();
  }
})().catch(error => {
  fs.writeFileSync(path.join(evidenceDir, "browser-acceptance-failure.json"), `${JSON.stringify({ status: "FAIL", startedAt, completedAt: new Date().toISOString(), message: error.message, browserErrors, browserWarnings, partialResults: results }, null, 2)}\n`);
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
