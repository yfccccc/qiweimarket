const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const root = path.resolve(__dirname, "..");
const port = process.env.HTTP_ACCEPTANCE_PORT || "3216";
const baseUrl = `http://127.0.0.1:${port}`;
const businessPackId = "bp-cnas-sample";
const fixtureCustomerId = "test-cnas-sales-http-loop";
const fixtureFollowUpAt = "2026-08-05T02:00:00.000Z";
const artifactDir = path.resolve(process.env.HTTP_ACCEPTANCE_ARTIFACT_DIR || path.join(process.env.TEMP || root, "marketclaw-http-acceptance"));
const reportPath = path.join(artifactDir, "local-http-acceptance.json");
const prisma = new PrismaClient();
let serverGeneration = 0;

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function portAvailable() {
  return new Promise(resolve => {
    const server = net.createServer();
    server.unref();
    server.once("error", () => resolve(false));
    server.listen({ host: "127.0.0.1", port: Number(port), exclusive: true }, () => server.close(() => resolve(true)));
  });
}

function listeningPids() {
  if (process.platform !== "win32") return [];
  const result = spawnSync("netstat", ["-ano", "-p", "tcp"], { encoding: "utf8", timeout: 10000 });
  if (result.status !== 0) return [];
  return String(result.stdout || "").split(/\r?\n/).flatMap(line => {
    const fields = line.trim().split(/\s+/);
    if (fields.length < 5 || fields[3] !== "LISTENING") return [];
    const localPort = Number(fields[1].match(/:(\d+)$/)?.[1]);
    return localPort === Number(port) ? [Number(fields[4])] : [];
  }).filter(Number.isInteger);
}

async function waitUntil(check, timeoutMs, description) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(250);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function snapshotRealSalesCustomer() {
  const customer = await prisma.customer.findUniqueOrThrow({ where: { id: "lead-001" } });
  const recordCount = await prisma.battleRecord.count({ where: { customerId: "lead-001" } });
  return { customer: { lastCommunication: customer.lastCommunication, nextAction: customer.nextAction, nextFollowUpAt: customer.nextFollowUpAt?.toISOString() ?? null }, recordCount };
}

async function cleanupFixture() {
  await prisma.battleRecord.deleteMany({ where: { customerId: fixtureCustomerId } });
  await prisma.customer.deleteMany({ where: { id: fixtureCustomerId } });
}

async function setupFixture() {
  await cleanupFixture();
  const source = await prisma.customer.findFirstOrThrow({ where: { enterpriseId: "enterprise-local", businessPackId } });
  await prisma.customer.create({ data: {
    id: fixtureCustomerId, enterpriseId: source.enterpriseId, businessPackId,
    name: "TEST ONLY - CNAS Sales HTTP Fixture", contact: "测试联系人",
    stage: source.stage, coreNeed: source.coreNeed, obstacle: source.obstacle,
    stakeholderRead: source.stakeholderRead, lastCommunication: "测试夹具初始沟通",
    risk: source.risk, opportunity: "仅用于自动验收", nextAction: "等待自动验收", nextFollowUpAt: null
  } });
}

async function startApp() {
  if (!await portAvailable()) throw new Error(`Refusing to start: 127.0.0.1:${port} is already owned by another process`);
  const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
  serverGeneration += 1;
  const distDir = `${process.env.MARKETCLAW_NEXT_DIST_DIR || ".next-http-acceptance"}-run${serverGeneration}`;
  const child = spawn(process.execPath, [next, "dev", "-H", "127.0.0.1", "-p", port], {
    cwd: root,
    env: { ...process.env, AUTH_MODE: "test", MARKETCLAW_NEXT_DIST_DIR: distDir },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child._output = "";
  child._ownedListenerPids = new Set();
  child._distDir = distDir;
  child.stdout?.on("data", chunk => { child._output += chunk.toString(); });
  child.stderr?.on("data", chunk => { child._output += chunk.toString(); });
  return child;
}
async function waitForApp(child) {
  let last = "NO_RESPONSE";
  for (let attempt=0; attempt<80; attempt+=1) {
    if (child?.exitCode !== null) throw new Error(`本地应用进程提前退出: ${child.exitCode}\n${child._output || ""}`);
    try {
      const response=await fetch(baseUrl);
      last = `${response.status} ${response.statusText}`;
      if (response.ok) {
        for (const pid of listeningPids()) child._ownedListenerPids.add(pid);
        if (process.platform === "win32" && child._ownedListenerPids.size === 0) throw new Error(`Ready server has no attributable listener on ${port}`);
        return;
      }
      last += ` ${String(await response.text()).slice(0, 240)}`;
    } catch (error) {
      last = error instanceof Error ? error.message : "FETCH_FAILED";
    }
    await delay(500);
  }
  throw new Error(`本地应用未在预期时间内启动: ${last}\n${child?._output || ""}`);
}
async function stopApp(child) {
  if (!child) return;
  if (child.exitCode === null) child.kill("SIGTERM");
  try {
    await waitUntil(async () => child.exitCode !== null && await portAvailable(), 10000, `graceful shutdown of pid ${child.pid}`);
  } catch {
    if (process.platform === "win32" && child.exitCode === null) {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { encoding: "utf8", timeout: 10000 });
    } else if (child.exitCode === null) {
      child.kill("SIGKILL");
    }
    const currentListeners = listeningPids();
    for (const listenerPid of currentListeners) {
      if (!child._ownedListenerPids.has(listenerPid)) {
        throw new Error(`Refusing to terminate unowned listener pid ${listenerPid} on ${port}`);
      }
      spawnSync("taskkill", ["/pid", String(listenerPid), "/T", "/F"], { encoding: "utf8", timeout: 10000 });
    }
    await waitUntil(portAvailable, 10000, `listener release on 127.0.0.1:${port}`);
  }
  child.stdout?.destroy();
  child.stderr?.destroy();
}
async function fetchWithRetry(url, options) {
  let lastError;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      return await fetch(url, options);
    } catch (error) {
      lastError = error;
      await delay(500);
    }
  }
  throw lastError;
}
async function json(url, options) { const response=await fetchWithRetry(`${baseUrl}${url}`,options); const payload=await response.json().catch(()=>({})); if(!response.ok) throw new Error(`${url}: ${JSON.stringify(payload)}`); return payload; }

async function verifyRoutes(child) {
  const routes=["/","/wecom-sidebar/advisor?businessPackId=bp-cnas-sample&customerId=lead-001","/wecom-sidebar/arsenal?businessPackId=bp-cnas-sample&customerId=lead-001","/wecom-sidebar/customer-sandbox?businessPackId=bp-cnas-sample&customerId=lead-001","/wecom-sidebar/action-log?businessPackId=bp-cnas-sample&customerId=lead-001"];
  const focusedShells = {
    "/wecom-sidebar/advisor": "advisor-focus-shell",
    "/wecom-sidebar/arsenal": "arsenal-focus-shell",
    "/wecom-sidebar/customer-sandbox": "customer-sandbox-focus-shell",
    "/wecom-sidebar/action-log": "action-log-focus-shell"
  };
  for (const route of routes) {
    let response; let html="";
    for (let attempt=0; attempt<20; attempt+=1) {
      response=await fetchWithRetry(`${baseUrl}${route}`,{redirect:"manual"});
      if ([307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        if (!location) throw new Error(`${route} canonical redirect is missing Location`);
        const canonicalUrl = new URL(location, baseUrl);
        if (canonicalUrl.origin !== new URL(baseUrl).origin
          || !canonicalUrl.searchParams.get("businessPackId")
          || !canonicalUrl.searchParams.get("customerId")) {
          throw new Error(`${route} redirected outside the canonical customer/BusinessPack context: ${canonicalUrl}`);
        }
        response=await fetchWithRetry(canonicalUrl,{redirect:"manual"});
      }
      html=await response.text();
      if(response.status===200 && html.includes("MarketClaw")) break;
      await delay(500);
    }
    if(response.status!==200 || !html.includes("MarketClaw")) throw new Error(`${route} 不是可用产品页面: ${response.status}\n${child?._output || "NO_SERVER_OUTPUT"}`);
    if(route.startsWith("/wecom-sidebar")) {
      const routePath = route.split("?")[0];
      const expectedShell = focusedShells[routePath] || "wecom-workbench";
      if(!html.includes('data-channel="wecom"') || !html.includes(expectedShell)) throw new Error(`${route} 未渲染企业微信侧边栏工作台`);
    }
  }
}

async function runScenario() {
  const initial=await json(`/api/state?businessPackId=${businessPackId}`);
  const requiredMaterialIds=Array.from({length:8},(_,index)=>`mat-00${index+1}`);
  if(initial.currentBusinessPack.id!==businessPackId || !requiredMaterialIds.every(id=>initial.arsenal.some(item=>item.id===id))) throw new Error("CNAS BusinessPack 数据不完整");
  const customer=initial.customers.find(item=>item.id===fixtureCustomerId);
  if(!customer) throw new Error("专用 HTTP 测试客户不存在");
  const communication=`HTTP验收-${Date.now()}：客户想确认 CNAS 周期、费用和风险。`;
  const analysis=(await json("/api/battle/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enterpriseId:initial.enterprise.id,businessPackId,customerId:customer.id,channel:"web",conversationContext:communication,communication})})).analysis;
  if(!analysis.replies?.short || !analysis.replies?.standard || !analysis.replies?.detailed || !analysis.recommendedArsenalIds.length) throw new Error("参谋结果不完整");
  const draft=await json("/api/channel/draft",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({businessPackId,customerId:customer.id,content:analysis.replies.standard})});
  if(draft.automaticSendEnabled!==false || draft.remoteCallMade!==false) throw new Error("草稿边界失效");
  const editedReply=`${analysis.replies.standard}\n\n人工补充：请先按自查表整理现有资料。`;
  const record=(await json("/api/battle/record",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enterpriseId:initial.enterprise.id,businessPackId,customerId:customer.id,channel:"web",conversationContext:communication,originalCommunication:communication,finalReply:editedReply,arsenalIds:analysis.recommendedArsenalIds,actionTaken:"HTTP验收临时记录",nextAction:analysis.recommendedAction,followUpAt:fixtureFollowUpAt})})).record;
  return { customerId:customer.id, recordId:record.id, communication };
}

async function main() {
  fs.mkdirSync(artifactDir,{recursive:true}); let app; let scenario; const leadBaseline=await snapshotRealSalesCustomer();
  try {
    await setupFixture(); app=await startApp();
    await waitForApp(app); await verifyRoutes(app); scenario=await runScenario(); await stopApp(app); app=await startApp(); await waitForApp(app);
    const restarted=await json(`/api/state?businessPackId=${businessPackId}`, { cache: "no-store" });
    const persistedRecord = restarted.records.find(record=>record.id===scenario.recordId);
    if(!persistedRecord || new Date(persistedRecord.followUpAt).toISOString()!==fixtureFollowUpAt || !restarted.customers.some(customer=>customer.id===scenario.customerId && customer.lastCommunication===scenario.communication)) throw new Error("刷新或重启持久化失败");
    const foreignLeak=await prisma.arsenalItem.count({where:{businessPackId:{not:businessPackId},title:{contains:"CNAS"}}}); if(foreignLeak!==0) throw new Error(`CNAS 跨业务包泄漏: ${foreignLeak}`);
    await cleanupFixture();
    const leadAfter=await snapshotRealSalesCustomer();
    if(JSON.stringify(leadAfter)!==JSON.stringify(leadBaseline)) throw new Error("HTTP 验收修改了真人销售客户 lead-001");
    const report={status:"PASS",realHttpAcceptancePassed:true,legacyDeepLinksRendered:true,wecomBrowserDemoMode:true,threeReplyModesVerified:true,draftBoundaryVerified:true,battleRecordPersistenceVerified:true,followUpDateReadbackVerified:true,applicationRestartPersistenceVerified:true,businessPackIsolationVerified:true,crossBusinessPackLeakage:foreignLeak,dedicatedFixtureId:fixtureCustomerId,fixtureCleanupVerified:true,lead001Unchanged:true};
    fs.writeFileSync(reportPath,`${JSON.stringify(report,null,2)}\n`); console.log(JSON.stringify(report,null,2));
  } finally {
    await stopApp(app).catch(()=>{});
    await cleanupFixture().catch(()=>{});
    await prisma.$disconnect();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
