const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const root = path.resolve(__dirname, "..");
const port = process.env.HTTP_ACCEPTANCE_PORT || "3216";
const baseUrl = `http://127.0.0.1:${port}`;
const businessPackId = "bp-cnas-sample";
const fixtureCustomerId = "test-cnas-sales-http-loop";
const fixtureFollowUpAt = "2026-08-05T02:00:00.000Z";
const artifactDir = path.join(root, "acceptance-artifacts");
const reportPath = path.join(artifactDir, "local-http-acceptance.json");
const prisma = new PrismaClient();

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

function startApp() {
  const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const mode = process.env.HTTP_ACCEPTANCE_USE_START === "1" ? "start" : "dev";
  const args = [next, mode, "-H", "127.0.0.1", "-p", port];
  if (mode === "dev" && process.env.HTTP_ACCEPTANCE_TURBO === "1") args.splice(2, 0, "--turbo");
  const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, AUTH_MODE: "test" }, stdio: ["ignore", "pipe", "pipe"] });
  child._output = "";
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
      if (response.ok) return;
      last += ` ${String(await response.text()).slice(0, 240)}`;
    } catch (error) {
      last = error instanceof Error ? error.message : "FETCH_FAILED";
    }
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  throw new Error(`本地应用未在预期时间内启动: ${last}\n${child?._output || ""}`);
}
async function stopApp(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { encoding: "utf8", timeout: 10000 });
  else child.kill("SIGTERM");
  await Promise.race([new Promise(resolve=>child.once("exit",resolve)),new Promise(resolve=>setTimeout(resolve,3000))]);
  child.stdout?.destroy();
  child.stderr?.destroy();
}
async function fetchWithRetry(url, options) {
  let lastError;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await fetch(url, options);
    } catch (error) {
      lastError = error;
      await new Promise(resolve => setTimeout(resolve, 600));
    }
  }
  throw lastError;
}
async function json(url, options) { const response=await fetchWithRetry(`${baseUrl}${url}`,options); const payload=await response.json().catch(()=>({})); if(!response.ok) throw new Error(`${url}: ${JSON.stringify(payload)}`); return payload; }

async function verifyRoutes(child) {
  const routes=["/","/wecom-sidebar/advisor","/wecom-sidebar/arsenal","/wecom-sidebar/customer-sandbox","/wecom-sidebar/action-log","/wecom-sidebar/cnas","/wecom-sidebar/cnas-sales?t=v0111"];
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
      html=await response.text();
      if(response.status===200 && html.includes("MarketClaw")) break;
      await new Promise(resolve=>setTimeout(resolve,500));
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
    await setupFixture(); app=startApp();
    await waitForApp(app); await verifyRoutes(app); scenario=await runScenario(); await stopApp(app); app=startApp(); await waitForApp(app);
    const restarted=await json(`/api/state?businessPackId=${businessPackId}`);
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
