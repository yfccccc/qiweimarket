const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fork } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");
const url = "postgresql://postgres@127.0.0.1:55464/pr118_acceptance_20261128?connection_limit=2&pool_timeout=10";
process.env.DATABASE_URL = url;
global.fetch = async () => { throw new Error("External network forbidden in PostgreSQL acceptance"); };
const sql = [];
const prisma = new PrismaClient({ datasources: { db: { url } }, log: [{ emit: "event", level: "query" }] });
prisma.$on("query", event => sql.push({ at: event.timestamp, query: event.query, duration: event.duration }));
const checkpoint = loadTypescriptModule(path.resolve(__dirname, "../lib/wecom/read-checkpoint.ts"), {
  "@/lib/prisma": { prisma }, "server-only": {}
});
const raw = error => ({ name:error.name, code:error.code, message:error.message, stack:error.stack, meta:error.meta });
if (process.argv[2] === "worker") {
  (async () => {
    const backend = await prisma.$queryRawUnsafe("SELECT pg_backend_pid() AS pid");
    process.send({ type:"ready", pid:process.pid, backend });
    process.on("message", async message => {
      if (message.type === "close") { await prisma.$disconnect(); process.disconnect(); return; }
      const start = new Date().toISOString();
      try {
        let value;
        if (message.type === "acquire") value = await checkpoint.acquireReadCheckpoint(message.scope);
        else if (message.type === "finish") value = await checkpoint.finishReadCheckpoint(message.id,message.token,message.data);
        else if (message.type === "valid") value = await checkpoint.assertReadLease(message.id,message.token);
        else throw new Error("Unknown worker operation");
        process.send({ type:"result", pid:process.pid, start, end:new Date().toISOString(), value,
          outcome: message.type === "acquire" ? (value ? "ACQUIRED" : "WAITING") : "RETURNED", sql });
      } catch(error) { process.send({type:"result",pid:process.pid,start,end:new Date().toISOString(),error:raw(error),sql}); }
      if (!message.hold) { await prisma.$disconnect(); process.disconnect(); }
    });
  })().catch(error=>{ console.error(error); process.exitCode=1; });
} else {
  const report = { startedAt:new Date().toISOString(), scope:"Real PostgreSQL/Prisma/checkpoint code; no external provider; no memory database",
    database:"127.0.0.1:55464/pr118_acceptance_20261128", workers:8, freshRounds:5, groups:[] };
  const children=[];
  const output=path.resolve(__dirname,"../docs/acceptance/pr118-review-20261128/p0-3/repeated-and-recovery.json");
  function worker() {
    const child=fork(__filename,["worker"],{env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,TEMP:process.env.TEMP,TMP:process.env.TMP,DATABASE_URL:url},
      stdio:["ignore","pipe","pipe","ipc"],windowsHide:true});
    children.push(child);
    const state={child,stderr:""};
    child.stdout.resume();
    child.stderr.on("data",data=>state.stderr+=data);
    state.exit=new Promise(resolve=>child.once("exit",(code,signal)=>resolve({code,signal,pid:child.pid})));
    const pending = type => new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error("Worker "+type+" timeout "+child.pid)),30000);
      const handler=m=>{if(m.type===type){clearTimeout(timer);child.off("message",handler);resolve(m);}};
      child.on("message",handler);
      child.once("error",error=>{clearTimeout(timer);reject(error);});
      child.once("exit",code=>{clearTimeout(timer);reject(new Error("Worker exited before "+type+": "+code+" "+state.stderr));});
    });
    state.ready=pending("ready");
    state.result=pending("result");
    // Attach early rejection observers; all promises are awaited by contest/operation.
    state.ready.catch(()=>{}); state.result.catch(()=>{});
    return state;
  }
  async function contest(name,scope,{hold=false,winners=1}={}) {
    const states=Array.from({length:8},worker);
    const identities=await Promise.all(states.map(s=>s.ready));
    assert.equal(new Set(identities.map(x=>x.pid)).size,8);
    assert.equal(new Set(identities.map(x=>x.backend[0].pid)).size,8);
    const barrierReleasedAt=new Date().toISOString();
    states.forEach(s=>s.child.send({type:"acquire",scope,hold}));
    const results=await Promise.all(states.map(s=>s.result));
    const persisted=await prisma.wecomReadCheckpoint.findUnique({where:{id:scope.id}});
    const group={name,identities,barrierReleasedAt,scope,results,persisted};
    report.groups.push(group);
    assert.equal(results.filter(x=>x.error).length,0,"P0: concurrent acquisition must not throw");
    assert.equal(results.filter(x=>x.value).length,winners,"P0: exact lease owner count");
    assert.equal(results.filter(x=>x.outcome==="WAITING").length,8-winners);
    assert.equal(await prisma.wecomReadCheckpoint.count({where:{id:scope.id}}),1);
    const inserts=results.flatMap(x=>x.sql.filter(q=>q.query.startsWith('INSERT INTO "public"."WecomReadCheckpoint"')));
    assert.equal(inserts.length,8,"Each process must attempt the real atomic insert");
    assert.ok(inserts.every(q=>/ON CONFLICT DO NOTHING/.test(q.query)),"Actual SQL must be conflict-safe");
    if(winners) {
      const lease=results.find(x=>x.value).value;
      assert.equal(persisted.leaseToken,lease.leaseToken);
      assert.match(lease.leaseToken,/^[0-9a-f-]{36}$/);
      assert.equal(await checkpoint.assertReadLease(scope.id,lease.leaseToken),true);
    }
    if(!hold) await Promise.all(states.map(s=>s.exit));
    group.status="PASS";
    return {group,states};
  }
  async function operation(name,message) {
    const state=worker(), identity=await state.ready;
    state.child.send(message);
    const result=await state.result;
    report.groups.push({name,identity,result});
    assert.ok(!result.error,JSON.stringify(result.error));
    await state.exit;
    return result.value;
  }
  (async()=>{
    report.server=await prisma.$queryRawUnsafe("SELECT version(), current_database(), current_setting('max_connections') AS max_connections");
    assert.match(report.server[0].version,/PostgreSQL 17\.4 /);
    assert.equal(report.server[0].current_database,"pr118_acceptance_20261128");
    report.prismaVersion=require("@prisma/client/package.json").version;
    assert.equal(report.prismaVersion,"6.12.0");
    report.indexes=await prisma.$queryRawUnsafe('SELECT indexname,indexdef FROM pg_indexes WHERE tablename = \'WecomReadCheckpoint\'');
    const unique=report.indexes.filter(x=>x.indexdef.includes("UNIQUE INDEX"));
    assert.equal(unique.length,1);
    assert.match(unique[0].indexdef,/\(id\)$/);
    report.migrations=await prisma.$queryRawUnsafe('SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at');
    assert.equal(report.migrations.length,32);
    assert.ok(report.migrations.every(x=>x.finished_at&&!x.rolled_back_at));
    const run=Date.now().toString();
    const enterprise=await prisma.enterprise.create({data:{id:"p03-"+run,name:"PR118 isolated synthetic enterprise"}});
    const base={enterpriseId:enterprise.id,corpId:"synthetic-corp",conversationScope:"synthetic-customer-a"};
    let first;
    for(let round=0;round<5;round++) {
      const scope={...base,id:"p03-fresh-"+run+"-"+round};
      assert.equal(await prisma.wecomReadCheckpoint.count({where:{id:scope.id}}),0,"Clean first-create state, no pre-seeding");
      const result=await contest("fresh-eight-process-round-"+round,scope);
      assert.equal(result.group.persisted.attempts,1);
      if(round===0) first=scope;
    }
    const notification=await prisma.wecomDataZoneNotification.create({data:{enterpriseId:enterprise.id,suiteId:"synthetic-suite",corpId:base.corpId,
      notifyIdHash:"p03-notify-"+run,notifyIdCiphertext:"synthetic-only"}});
    await prisma.wecomReadCheckpoint.update({where:{id:first.id},data:{notificationId:notification.id,revision:"knowledge-r1",
      payloadJson:JSON.stringify({taskId:"original-task-"+run,receipt:"preserve"})}});
    const protectedRow=await prisma.wecomReadCheckpoint.findUniqueOrThrow({where:{id:first.id}});
    await contest("existing-lease-version-task-receipt-preserved",first,{winners:0});
    assert.deepEqual(await prisma.wecomReadCheckpoint.findUniqueOrThrow({where:{id:first.id}}),protectedRow);
    const crashScope={...base,id:"p03-crash-"+run};
    const crash=await contest("crash-lease-acquisition",crashScope,{hold:true});
    const old=crash.group.results.find(x=>x.value);
    const winner=crash.states.find(s=>s.child.pid===old.pid);
    winner.child.kill();
    const killed=await winner.exit;
    for(const state of crash.states) if(state!==winner) state.child.send({type:"close"});
    await Promise.all(crash.states.filter(s=>s!==winner).map(s=>s.exit));
    report.crash={pid:old.pid,exit:killed,at:new Date().toISOString(),token:old.value.leaseToken};
    await contest("restarted-processes-wait-for-unexpired-lease",crashScope,{winners:0});
    await prisma.wecomReadCheckpoint.update({where:{id:crashScope.id},data:{leaseUntil:new Date(Date.now()-1),
      revision:"knowledge-r2",payloadJson:JSON.stringify({taskId:"crashed-original-task",receipt:"preserve"})}});
    report.expiryMethod="Only this synthetic row's database lease deadline moved into the past; real wall-clock comparisons, production LEASE_MS remains 5 minutes.";
    assert.equal(await operation("expired-token-invalid",{type:"valid",id:crashScope.id,token:old.value.leaseToken}),false);
    const recovery=await contest("eight-restarted-processes-expired-lease-CAS",crashScope);
    const fresh=recovery.group.results.find(x=>x.value).value;
    assert.notEqual(fresh.leaseToken,old.value.leaseToken);
    assert.equal(recovery.group.persisted.attempts,2);
    assert.equal(recovery.group.persisted.revision,"knowledge-r2");
    assert.equal(JSON.parse(recovery.group.persisted.payloadJson).taskId,"crashed-original-task");
    const beforeStale=await prisma.wecomReadCheckpoint.findUniqueOrThrow({where:{id:crashScope.id}});
    assert.equal((await operation("old-process-token-cannot-complete-new-lease",{type:"finish",id:crashScope.id,token:old.value.leaseToken,
      data:{status:"done",revision:"obsolete",payloadJson:"overwrite-attempt"}})).count,0);
    assert.deepEqual(await prisma.wecomReadCheckpoint.findUniqueOrThrow({where:{id:crashScope.id}}),beforeStale);
    assert.equal((await operation("new-process-token-completes-once",{type:"finish",id:crashScope.id,token:fresh.leaseToken,
      data:{status:"done",revision:"knowledge-r2"}})).count,1);
    assert.equal((await operation("duplicate-completion-rejected",{type:"finish",id:crashScope.id,token:fresh.leaseToken,
      data:{status:"done",revision:"overwrite-attempt"}})).count,0);
    await contest("completed-receipt-not-reacquired",crashScope,{winners:0});
    const finished=await prisma.wecomReadCheckpoint.findUniqueOrThrow({where:{id:crashScope.id}});
    assert.equal(finished.revision,"knowledge-r2");
    assert.equal(JSON.parse(finished.payloadJson).taskId,"crashed-original-task");
    assert.equal(finished.leaseToken,null);
    // Native DO NOTHING must not swallow unrelated database failures.
    await assert.rejects(checkpoint.acquireReadCheckpoint({...base,id:"invalid-fk-"+run,enterpriseId:"absent-"+run}),{code:"P2003"});
    report.negativeContract="Missing-enterprise FK raises P2003; unrelated errors are not swallowed.";
    report.status="PASS";
    console.log("PASS five clean eight-process rounds; CAS, retained data, process crash/restart, expired lease and stale token fencing");
  })().catch(error=>{report.status="FAIL";report.failure=raw(error);console.error(error);process.exitCode=1;})
  .finally(async()=>{
    for(const child of children) if(child.exitCode===null&&child.signalCode===null) child.kill();
    await prisma.$disconnect();
    report.sql=sql; report.finishedAt=new Date().toISOString();
    fs.writeFileSync(output,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
    const saved=JSON.parse(fs.readFileSync(output,"utf8"));
    console.log("EVIDENCE_SAVED "+output+" status="+saved.status);
  });
}
