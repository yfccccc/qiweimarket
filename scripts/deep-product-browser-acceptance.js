const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const port = process.env.BROWSER_ACCEPTANCE_PORT || "3215";
const baseUrl = `http://127.0.0.1:${port}`;
const artifactDir = path.join(root, "acceptance-artifacts");

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function startApp() {
  const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [next, "dev", "--turbo", "-H", "127.0.0.1", "-p", port], {
    cwd: root,
    env: { ...process.env, AUTH_MODE: "disabled" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.output = "";
  child.stdout.on("data", chunk => { child.output += chunk.toString(); });
  child.stderr.on("data", chunk => { child.output += chunk.toString(); });
  return child;
}

async function stopApp(child) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    new Promise(resolve => child.once("exit", resolve)),
    delay(3000)
  ]);
}

async function waitForApp(child) {
  let last = "NO_RESPONSE";
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`app exited: ${child.exitCode}\n${child.output}`);
    try {
      const response = await fetch(baseUrl);
      last = `${response.status}`;
      if (response.ok) return;
    } catch (error) {
      last = error instanceof Error ? error.message : "FETCH_FAILED";
    }
    await delay(500);
  }
  throw new Error(`app not ready: ${last}\n${child.output}`);
}

async function expectVisible(page, text) {
  const locator = page.getByText(text, { exact: false }).first();
  await locator.waitFor({ state: "visible", timeout: 15000 });
}

async function main() {
  fs.mkdirSync(artifactDir, { recursive: true });
  const app = startApp();
  let browser;
  const consoleErrors = [];
  try {
    await waitForApp(app);
    const { chromium } = require("playwright");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 480, height: 1400 } });
    page.on("console", message => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    await page.goto(`${baseUrl}/wecom-sidebar/cnas-sales?t=v0111`, { waitUntil: "networkidle" });
    await expectVisible(page, "企业微信侧边栏作战台");
    await expectVisible(page, "当前客户");
    await expectVisible(page, "客户问题输入与上下文判断");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-wecom-480.png"), fullPage: true });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    if (overflow) throw new Error("480px viewport has horizontal overflow");

    await page.getByRole("button", { name: "生成参谋分析与三档回复" }).click();
    await expectVisible(page, "参谋分析完成");
    await page.getByRole("button", { name: /简短/ }).click();
    await page.getByLabel("人工编辑回复").fill("人工编辑保留验证：这条回复必须在切换后保留。");
    await page.getByRole("button", { name: /详细/ }).click();
    await page.getByRole("button", { name: /简短/ }).click();
    const value = await page.getByLabel("人工编辑回复").inputValue();
    if (value !== "人工编辑保留验证：这条回复必须在切换后保留。") throw new Error("reply edit state was not preserved");
    await page.getByRole("button", { name: "生成参谋分析与三档回复" }).click();
    await expectVisible(page, "当前回复含人工修改");
    const guardedValue = await page.getByLabel("人工编辑回复").inputValue();
    if (guardedValue !== value) throw new Error("regenerate overwrote a dirty reply without confirmation");
    await expectVisible(page, "重新生成并覆盖人工修改");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-reply-edit.png"), fullPage: true });

    await expectVisible(page, "匹配当前客户的资料和话术");
    await expectVisible(page, "动作、时间、目标和状态");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-material-followup.png"), fullPage: true });

    const moduleRoutes = {
      advisorPage: "/wecom-sidebar/advisor",
      arsenalPage: "/wecom-sidebar/arsenal",
      customerSandboxPage: "/wecom-sidebar/customer-sandbox",
      actionLogPage: "/wecom-sidebar/action-log"
    };
    for (const route of Object.values(moduleRoutes)) {
      await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
      await expectVisible(page, "企业微信侧边栏作战台");
      await expectVisible(page, "当前客户");
    }

    await page.setViewportSize({ width: 1366, height: 980 });
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    await expectVisible(page, "MarketClaw 客户作战台");
    await expectVisible(page, "当前客户");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-desktop.png"), fullPage: true });

    const report = {
      status: "PASS",
      wecom480NoHorizontalOverflow: true,
      currentCustomerAlwaysVisible: true,
      replyEditStatePreserved: true,
      dirtyReplyOverwriteGuarded: true,
      materialCustomerMatchVerified: true,
      ...Object.fromEntries(Object.keys(moduleRoutes).map(key => [key, true])),
      browserConsoleErrors: consoleErrors.length,
      screenshots: [
        "acceptance-artifacts/cnas-deep-wecom-480.png",
        "acceptance-artifacts/cnas-deep-reply-edit.png",
        "acceptance-artifacts/cnas-deep-material-followup.png",
        "acceptance-artifacts/cnas-deep-desktop.png"
      ]
    };
    if (consoleErrors.length) throw new Error(`browser console errors: ${consoleErrors.join(" | ")}`);
    fs.writeFileSync(path.join(artifactDir, "cnas-deep-browser-acceptance.json"), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (browser) await browser.close();
    await stopApp(app);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
