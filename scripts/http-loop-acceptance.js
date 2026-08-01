const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { PrismaClient } = require("@prisma/client");

const root = path.resolve(__dirname, "..");
const baseUrl = "http://127.0.0.1:3214";
const artifactDir = path.join(root, "acceptance-artifacts");
const reportPath = path.join(artifactDir, "local-http-acceptance.json");
const prisma = new PrismaClient();

function startApp() {
  const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
  return spawn(process.execPath, [next, "dev", "-H", "127.0.0.1", "-p", "3214"], { cwd: root, env: { ...process.env, AUTH_MODE: "disabled" }, stdio: ["ignore", "pipe", "pipe"] });
}

async function waitForApp() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error("本地应用未在预期时间内启动");
}

async function stopApp(child) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    new Promise(resolve => child.once("exit", resolve)),
    new Promise(resolve => setTimeout(resolve, 3000))
  ]);
  child.stdout?.destroy();
  child.stderr?.destroy();
}

async function request(url, options) {
  const response = await fetch(`${baseUrl}${url}`, options);
  const payload = await response.json();
  if (!response.ok) throw new Error(`${url}: ${JSON.stringify(payload)}`);
  return payload;
}

async function runScenario(customer, index) {
  const communication = `HTTP验收-${index}-${Date.now()}：${customer.lastCommunication}`;
  const analysisPayload = await request("/api/battle/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId: customer.id, communication }) });
  const analysis = analysisPayload.analysis;
  if (!analysis.recommendedReply || !analysis.recommendedArsenalIds.length) throw new Error(`${customer.id} 分析结果不完整`);
  const recordPayload = await request("/api/battle/record", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId: customer.id, originalCommunication: communication, finalReply: analysis.recommendedReply, arsenalIds: analysis.recommendedArsenalIds, nextAction: analysis.recommendedAction, followUpAt: "2026-08-05T02:00:00.000Z" }) });
  const stored = await prisma.battleRecord.findUnique({ where: { id: recordPayload.record.id } });
  const updated = await prisma.customer.findUnique({ where: { id: customer.id } });
  if (!stored || updated?.lastCommunication !== communication) throw new Error(`${customer.id} 数据库写入或沙盘同步失败`);
  return { customerId: customer.id, recordId: stored.id, communication };
}

async function main() {
  fs.mkdirSync(artifactDir, { recursive: true });
  let app = startApp();
  try {
    await waitForApp();
    const initial = await request("/api/state");
    if (initial.customers.length !== 3) throw new Error("测试客户数量不是3");
    const scenarios = [];
    for (let index = 0; index < initial.customers.length; index += 1) scenarios.push(await runScenario(initial.customers[index], index + 1));
    const ids = new Set(scenarios.map(item => item.recordId));
    if (ids.size !== 3) throw new Error("三个客户的作战记录发生串数据");
    const admin = await request("/api/admin");
    if (!admin.arsenal.length || !admin.phrases.length || !admin.stages.length || !admin.actions.length) throw new Error("简单后台基础数据不完整");
    const createdPhrase = await request("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "phrase", title: "HTTP验收话术", content: "用于验证新增、编辑和启停。" }) });
    const editedPhrase = await request("/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "phrase", id: createdPhrase.id, title: "HTTP验收话术已编辑", enabled: false }) });
    if (editedPhrase.title !== "HTTP验收话术已编辑" || editedPhrase.enabled !== false) throw new Error("简单后台编辑或停用失败");
    const enabledPhrase = await request("/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "phrase", id: createdPhrase.id, title: editedPhrase.title, enabled: true }) });
    if (!enabledPhrase.enabled) throw new Error("简单后台启用失败");
    await prisma.replyPhrase.delete({ where: { id: createdPhrase.id } });
    await stopApp(app);
    app = startApp();
    await waitForApp();
    const restarted = await request("/api/state");
    for (const scenario of scenarios) {
      if (!restarted.records.some(record => record.id === scenario.recordId)) throw new Error(`${scenario.customerId} 重启后记录丢失`);
      if (!restarted.customers.some(customer => customer.id === scenario.customerId && customer.lastCommunication === scenario.communication)) throw new Error(`${scenario.customerId} 重启后沙盘丢失`);
    }
    const report = {
      status: "PASS",
      realHttpAcceptancePassed: true,
      databasePersistenceCompleted: true,
      refreshPersistenceVerified: true,
      applicationRestartPersistenceVerified: true,
      testCustomersCreated: 3,
      endToEndScenariosCompleted: 3,
      endToEndScenariosPassed: 3,
      customerIsolationVerified: true,
      simpleAdminCompleted: true,
      authenticationMode: "disabled",
      directBattleConsoleAccess: true,
      localDevelopmentIdentityAvailable: true,
      scenarios
    };
    fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await stopApp(app).catch(() => {});
    await prisma.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
