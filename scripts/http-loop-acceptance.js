const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const root = path.resolve(__dirname, "..");
const port = process.env.HTTP_ACCEPTANCE_PORT || "3214";
const baseUrl = `http://127.0.0.1:${port}`;
const businessPackId = "bp-cnas-sample";
const artifactDir = path.join(root, "acceptance-artifacts");
const reportPath = path.join(artifactDir, "local-http-acceptance.json");
const prisma = new PrismaClient();

function startApp() {
  const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const mode = process.env.HTTP_ACCEPTANCE_USE_START === "1" ? "start" : "dev";
  const args = [next, mode, "-H", "127.0.0.1", "-p", port];
  if (mode === "dev" && process.env.HTTP_ACCEPTANCE_TURBO === "1") args.splice(2, 0, "--turbo");
  const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, AUTH_MODE: "disabled" }, stdio: ["ignore", "pipe", "pipe"] });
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
async function stopApp(child) { if (!child || child.exitCode !== null) return; child.kill("SIGTERM"); await Promise.race([new Promise(resolve=>child.once("exit",resolve)),new Promise(resolve=>setTimeout(resolve,3000))]); child.stdout?.destroy(); child.stderr?.destroy(); }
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

async function verifyRoutes() {
  const routes=["/","/wecom-sidebar/advisor","/wecom-sidebar/arsenal","/wecom-sidebar/customer-sandbox","/wecom-sidebar/action-log","/wecom-sidebar/cnas","/wecom-sidebar/cnas-sales?t=v0111"];
  for (const route of routes) { const response=await fetchWithRetry(`${baseUrl}${route}`,{redirect:"manual"}); const html=await response.text(); if(response.status!==200 || !html.includes("MarketClaw")) throw new Error(`${route} 不是可用产品页面: ${response.status}`); if(route.startsWith("/wecom-sidebar") && !html.includes("企业微信侧边栏作战台")) throw new Error(`${route} 未渲染企业微信侧边栏工作台`); }
}

async function runScenario() {
  const initial=await json(`/api/state?businessPackId=${businessPackId}`);
  const requiredMaterialIds=Array.from({length:8},(_,index)=>`mat-00${index+1}`);
  if(initial.currentBusinessPack.id!==businessPackId || initial.customers.length<1 || !requiredMaterialIds.every(id=>initial.arsenal.some(item=>item.id===id))) throw new Error("CNAS BusinessPack 数据不完整");
  const customer=initial.customers[0];
  const originalCommunication=customer.lastCommunication;
  const communication=`HTTP验收-${Date.now()}：客户想确认 CNAS 周期、费用和风险。`;
  const analysis=(await json("/api/battle/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enterpriseId:initial.enterprise.id,businessPackId,customerId:customer.id,channel:"web",conversationContext:communication,communication})})).analysis;
  if(!analysis.replies?.short || !analysis.replies?.standard || !analysis.replies?.detailed || !analysis.recommendedArsenalIds.length) throw new Error("参谋结果不完整");
  const draft=await json("/api/channel/draft",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({businessPackId,customerId:customer.id,content:analysis.replies.standard})});
  if(draft.automaticSendEnabled!==false || draft.remoteCallMade!==false) throw new Error("草稿边界失效");
  const editedReply=`${analysis.replies.standard}\n\n人工补充：请先按自查表整理现有资料。`;
  const record=(await json("/api/battle/record",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enterpriseId:initial.enterprise.id,businessPackId,customerId:customer.id,channel:"web",conversationContext:communication,originalCommunication:communication,finalReply:editedReply,arsenalIds:analysis.recommendedArsenalIds,actionTaken:"HTTP验收临时记录",nextAction:analysis.recommendedAction,followUpAt:"2026-08-05T02:00:00.000Z"})})).record;
  return { customerId:customer.id, recordId:record.id, communication, originalCommunication };
}

async function main() {
  fs.mkdirSync(artifactDir,{recursive:true}); let app=startApp(); let scenario;
  try {
    await waitForApp(app); await verifyRoutes(); scenario=await runScenario(); await stopApp(app); app=startApp(); await waitForApp(app);
    const restarted=await json(`/api/state?businessPackId=${businessPackId}`);
    if(!restarted.records.some(record=>record.id===scenario.recordId) || !restarted.customers.some(customer=>customer.id===scenario.customerId && customer.lastCommunication===scenario.communication)) throw new Error("刷新或重启持久化失败");
    const foreignLeak=await prisma.arsenalItem.count({where:{businessPackId:{not:businessPackId},title:{contains:"CNAS"}}}); if(foreignLeak!==0) throw new Error(`CNAS 跨业务包泄漏: ${foreignLeak}`);
    const report={status:"PASS",realHttpAcceptancePassed:true,legacyDeepLinksRendered:true,wecomBrowserDemoMode:true,threeReplyModesVerified:true,draftBoundaryVerified:true,battleRecordPersistenceVerified:true,applicationRestartPersistenceVerified:true,businessPackIsolationVerified:true,crossBusinessPackLeakage:foreignLeak};
    fs.writeFileSync(reportPath,`${JSON.stringify(report,null,2)}\n`); console.log(JSON.stringify(report,null,2));
  } finally {
    await stopApp(app).catch(()=>{});
    if(scenario) { await prisma.battleRecord.delete({where:{id:scenario.recordId}}).catch(()=>{}); await prisma.customer.update({where:{id:scenario.customerId},data:{lastCommunication:scenario.originalCommunication}}).catch(()=>{}); }
    await prisma.$disconnect();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
