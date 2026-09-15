const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const origin = process.env.MARKETCLAW_ACCEPTANCE_ORIGIN || "http://127.0.0.1:3214";
const executablePath = process.env.MARKETCLAW_BROWSER_EXECUTABLE || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const samplePath = path.join(os.tmpdir(), `marketclaw-knowledge-${process.pid}.md`);
fs.writeFileSync(samplePath, "原配精材采用三阶九法：\n一阶选材、二阶稳定、三阶精配。\n", "utf8");

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${origin}/login`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "进入管理员测试" }).click();
    await page.waitForURL(`${origin}/`);
    await page.goto(`${origin}/admin/knowledge`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("enterprise-knowledge-panel").waitFor();
    await page.getByLabel("企业资料名称").fill("原配精材工艺介绍");
    await page.getByLabel("上传 TXT 或 Markdown 企业资料").setInputFiles(samplePath);
    await page.getByRole("button", { name: "上传企业资料" }).click();
    await page.getByText("企业资料已上传，可以用于智能回复。").waitFor();
    await page.getByTestId("enterprise-knowledge-list").getByText("原配精材工艺介绍").waitFor();

    await page.evaluate(async () => {
      const response = await fetch("/api/auth/test-session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identity: "test-sales" }) });
      if (!response.ok) throw new Error("sales test identity switch failed");
    });
    await page.goto(`${origin}/wecom-sidebar/advisor?businessPackId=bp-sales-sample&customerId=sales-lead-001`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("粘贴客户原话").fill("你们原木板材为什么稳定？");
    await page.getByRole("button", { name: "生成推荐回复" }).click();
    await page.locator('[data-testid="advisor-generation-state"][data-state="success"]').waitFor({ timeout: 30000 });
    const reply = await page.getByLabel("编辑回复").inputValue();
    assert.match(reply, /^根据《原配精材工艺介绍》/);
    const citations = page.getByTestId("knowledge-citations");
    await citations.getByText("引用来源").waitFor();
    await citations.getByText("资料：《原配精材工艺介绍》").waitFor();
    await citations.getByText("位置：第2段").waitFor();
    console.log(JSON.stringify({ status: "PASS", adminEntry: "PASS", markdownUpload: "PASS", intelligentReply: "PASS", citationDisplay: "PASS", replyPrefix: "根据《原配精材工艺介绍》" }, null, 2));
  } finally {
    await browser.close();
  }
})().finally(() => fs.rmSync(samplePath, { force: true })).catch(error => {
  console.error(error);
  process.exit(1);
});
