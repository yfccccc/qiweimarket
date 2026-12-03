/* Synthetic baseline audit: executes the real service and knowledge module.
   Virtual 60-second schedule, 2ms transport latency; not an HTTP/DB capacity benchmark. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'),ts=require('typescript');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
class BoundaryError extends Error { constructor(code){super(code);this.code=code;} }
function load(file,overrides){const mod={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(ROOT,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(id=>Object.hasOwn(overrides,id)?overrides[id]:require(id),mod,mod.exports);return mod.exports;}
const EVIDENCE_DIR=path.join(ROOT,'docs/acceptance/pr118-review-20261128',process.env.PR118_LOAD_EVIDENCE_SUBDIR||'p0-2');
fs.mkdirSync(EVIDENCE_DIR,{recursive:true});
const RealDate=Date;
const delay=()=>new Promise(r=>setTimeout(r,2));
async function scenario(clients,mode,tabs=1){
 const metrics={clients,mode,tabs,scheduledSeconds:60,requests:0,contactChecks:0,knowledge:0,prepare:0,start:0,result:0,duplicatePrepare:0,duplicateStart:0,failures:0,expectedNoNotification:0,timeouts:0,maxConcurrent:0};
 let active=0,totalMs=0,notification=null,message=1; const notifications=[]; const scenarioEpoch=RealDate.now(); let virtualNow=scenarioEpoch; global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[virtualNow]));}static now(){return virtualNow;}};
 const resultCallTimes=new Map();
 const jobs=[],seenPrepare=new Set(),seenStart=new Set();
const checkpoints=[];
 const match=(r,w)=>Object.entries(w).every(([k,v])=>{
  if(k==='OR')return v.some(x=>match(r,x));
  if(k==='AND')return v.every(x=>match(r,x));
  if(k==='checkpoints')return !checkpoints.some(c=>c.notificationId===r.id&&match(c,v.none));
  if(v instanceof Date)return r[k]?.getTime()===v.getTime();
  if(v&&typeof v==='object'){
   if('lt'in v)return r[k]!=null&&r[k]<v.lt;
   if('lte'in v)return r[k]!=null&&r[k]<=v.lte;
   if('gt'in v)return r[k]!=null&&r[k]>v.gt;
  }
  return r[k]===v;
 });
 const copy=r=>r?{...r}:null;
 const prisma={
  wecomReadCheckpoint:{
   createMany:async({data,skipDuplicates=false})=>{const pending=[];for(const create of [].concat(data)){if([...checkpoints,...pending].some(r=>r.id===create.id)){if(skipDuplicates)continue;throw Object.assign(new Error('Duplicate checkpoint id'),{code:'P2002'});}pending.push({conversationScope:'',notificationId:null,status:'pending',revision:'',payloadJson:'{}',nextAttemptAt:new Date(),leaseUntil:null,leaseToken:null,attempts:0,errorCode:null,updatedAt:new Date(),...create});}checkpoints.push(...pending);return {count:pending.length};},
   findUniqueOrThrow:async({where})=>{const row=checkpoints.find(r=>match(r,where));if(!row)throw Object.assign(new Error('Checkpoint not found'),{code:'P2025'});return copy(row);},
   findUnique:async({where})=>copy(checkpoints.find(r=>match(r,where))),
   findFirst:async({where})=>copy(checkpoints.find(r=>match(r,where))),
   upsert:async({where,create})=>{let r=checkpoints.find(r=>match(r,where));if(!r){r={conversationScope:'',notificationId:null,status:'pending',revision:'',payloadJson:'{}',nextAttemptAt:new Date(),leaseUntil:null,leaseToken:null,attempts:0,errorCode:null,updatedAt:new Date(),...create};checkpoints.push(r);}return copy(r);},
   updateMany:async({where,data})=>{const rows=checkpoints.filter(r=>match(r,where));for(const r of rows){for(const [k,v]of Object.entries(data))r[k]=v&&typeof v==='object'&&'increment'in v?r[k]+v.increment:v;r.updatedAt=new Date();}return {count:rows.length};}
  },
  knowledgeSource:{findMany:async()=>[{id:'source',enterpriseId:'tenant',name:'source',type:'text',normalizedText:'synthetic',contentHash:hash('synthetic'),updatedAt:new Date(0)}]},
  wecomEmployeeBinding:{findMany:async()=>[{suiteId:'suite',corpId:'corp',wecomUserId:'member'}]},
  customer:{findFirst:async({where})=>where.enterpriseId==='tenant'&&where.id===where.wecomExternalUserId?{id:where.id}:null},
  wecomSmartReplyResult:{
   findFirst:async({where})=>[...jobs].reverse().find(r=>match(r,where))||null,
   upsert:async({create})=>{let row=jobs.find(r=>['enterpriseId','customerId','conversationScope','messageId'].every(k=>r[k]===create[k]));if(!row){row={id:'r'+jobs.length,createdAt:new Date(),...create};jobs.push(row);}return {...row};},
   updateMany:async({where,data})=>{const rows=jobs.filter(r=>match(r,where));rows.forEach(r=>Object.assign(r,data));return {count:rows.length};}
  },
  wecomDataZoneNotification:{
   findFirst:async({where})=>copy(notifications.find(n=>match(n,where))),
   updateMany:async({where,data})=>{if(notification&&match(notification,where)){Object.assign(notification,data);return {count:1};}return {count:0};}
  }
 };
 const actualClient=load('lib/wecom/datazone-client.ts',{'@/lib/wecom/provider-client':{}});
 const actualApi=load('lib/sales/api-error.ts',{'@/lib/auth-mode':{},'@/lib/wecom/provider-client':{}});
 const client={
  DATAZONE_REPLY_CONTRACT:'three-strategy-v4',DATAZONE_ABILITIES:{knowledge:'knowledge',prepare:'prepare',start:'start',result:'result'},DataZoneError:actualClient.DataZoneError,
  opaqueHash:hash,safeDataZoneError:e=>e.code||'UNEXPECTED',assertDataZoneAvailable:async()=>{},dataZoneConfiguration:()=>({programId:'synthetic-program',modelAbilityId:'synthetic'}),
  decryptDataZoneSecretKey:()=> 'synthetic',parsePreparedMessages:x=>x,parseAnalysis:x=>x.analysis?{status:'ready',analysis:x.analysis}:x,
  callDataZoneProgram:async(corp,ability,input,notifyId)=>{
   metrics[ability]++;await delay();
   if(ability==='result'){const calls=resultCallTimes.get(input.jobid)||[];calls.push(virtualNow);resultCallTimes.set(input.jobid,calls);}
   if(ability==='knowledge')return {status:'KNOWLEDGE_READY',knowledge_revision:input.knowledge_revision,kb_id:'kb'};
   if(ability==='prepare'){
    const selected=notifications.find(n=>n.id===notifyId); const key=selected.id+':'+input.external_userid;
    if(seenPrepare.has(key))metrics.duplicatePrepare++;seenPrepare.add(key);
    if(mode==='syncing')return {status:'SYNCING'};
    if(mode==='empty')return [];
    return [{msgid:input.external_userid+'-'+selected.message,send_time:selected.message}];
   }
   if(ability==='start'){if(seenStart.has(input.operation_id))metrics.duplicateStart++;seenStart.add(input.operation_id);return {status:'ANALYSIS_STARTED',jobid:input.operation_id};}
   if(mode==='analyzing')return {status:'pending'};
   return {status:'ready',analysis:{reply_options:['稳妥回应','价值沟通','推进下一步'].map(level=>({level,text:'synthetic',status:'ready',source_refs:[{source_id:'source',content_hash:hash('synthetic')}]}))}};
  }
 };
 const overrides={'@/lib/prisma':{prisma},'@/lib/wecom/datazone-client':client,'@/lib/knowledge/knowledge-mvp':{knowledgeMvpEnabled:()=>true},'@/lib/wecom/provider-client':{getVerifiedExternalContact:async()=>{metrics.contactChecks++;await delay();}},'@/lib/wecom/configuration':{configuredSuiteId:()=> 'suite'},'@/lib/wecom/secret-store':{decryptWecomCredential:x=>x},'@/lib/sales/api-error':{SalesFlowError:actualApi.SalesFlowError}};
 assert.equal(new actualClient.DataZoneError('DATAZONE_KNOWLEDGE_PENDING') instanceof actualApi.SalesFlowError,false);
 overrides['@/lib/wecom/read-checkpoint']=load('lib/wecom/read-checkpoint.ts',overrides);
 overrides['@/lib/wecom/datazone-knowledge']=load('lib/wecom/datazone-knowledge.ts',overrides);
 // Two independent service module instances share the synthetic atomic store.
 const services=[load('lib/sales/current-conversation-reply.ts',overrides),load('lib/sales/current-conversation-reply.ts',overrides)];
 process.env.WECOM_DATAZONE_PILOT_JSON=JSON.stringify({enterpriseId:'tenant',userId:'user',suiteId:'suite',corpId:'corp',agentId:'agent',wecomUserId:'member'});
 let currentRound=-1;
 const failureDetails=[];
 const invoke=async(i,t)=>{metrics.requests++;active++;metrics.maxConcurrent=Math.max(active,metrics.maxConcurrent);const start=performance.now();try{
  await services[t%2].currentConversationReply({enterpriseId:'tenant',userId:'user',role:'sales'},{customerId:'c'+i,externalUserId:'c'+i});
 }catch(e){if(e.code==='DATAZONE_NO_NOTIFICATION')metrics.expectedNoNotification++;else {failureDetails.push({customer:"c"+i,round:currentRound,code:e.code,message:e.message,stack:e.stack});metrics.failures++;if(/TIMEOUT/.test(e.code))metrics.timeouts++;}}finally{totalMs+=performance.now()-start;active--;}};
 const rounds=mode==='analyzing'?50:12;
 for(let round=0;round<rounds;round++){
  currentRound=round;
  virtualNow=scenarioEpoch+round*(mode==="analyzing"?1200:5000);
  if(mode!=='idle'&&(!notification||(mode==='continuous'&&round%4===0))){message++;notification={id:'n'+message,enterpriseId:'tenant',corpId:'corp',suiteId:'suite',message,status:'pending',receivedAt:new Date(),claimedAt:null,notifyIdCiphertext:'n'+message};notifications.push(notification);}
  await Promise.all(Array.from({length:clients*tabs},(_,i)=>invoke(Math.floor(i/tabs),i%tabs)));
 }
 metrics.averageResponseMs=+(totalMs/metrics.requests).toFixed(3);metrics.failureRate=metrics.failures/metrics.requests;metrics.timeoutRate=metrics.timeouts/metrics.requests;metrics.analysisRows=jobs.length;
 metrics.frontendRequestsPerVirtualMinute=metrics.requests;metrics.dataZoneCallsPerVirtualMinute=metrics.knowledge+metrics.prepare+metrics.start+metrics.result;
 metrics.wecomContactCallsPerVirtualMinute=metrics.contactChecks;
 // Provider pagination/token/permission and actual network capacity are intentionally not fabricated.
 metrics.measurementScope='service calls with synthetic transport and atomic memory storage; excludes token/auth overhead; no real PostgreSQL';
 fs.writeFileSync(path.join(EVIDENCE_DIR,"last-load-scenario.json"),JSON.stringify({metrics,failureDetails},null,2));
 assert.equal(metrics.duplicateStart,0);assert.equal(metrics.failures,0);
 if(mode==="idle"){assert.equal(metrics.contactChecks,0);assert.equal(metrics.knowledge,0);}
 if(mode==="empty"){assert.equal(metrics.prepare,clients);assert.equal(metrics.contactChecks,clients);}
 if(mode==="continuous")assert.equal(jobs.length,clients*3,"each customer receives all three notifications");
 if(mode==="analyzing"){assert.ok(metrics.result<=clients*12,"result query budget");assert.equal(metrics.duplicatePrepare,0,"knowledge wait must not repeat prepare");for(const calls of resultCallTimes.values())for(let i=1;i<calls.length;i++)assert.ok(calls[i]-calls[i-1]>=5000,"same task queried before due time");}
 assert.equal(virtualNow-scenarioEpoch,(rounds-1)*(mode==="analyzing"?1200:5000),"fixed virtual schedule");
 if(mode!=="idle"&&mode!=="empty"&&mode!=="syncing")assert.equal(metrics.knowledge,1,"one knowledge sync per enterprise/revision");
 global.Date=RealDate;
 return metrics;
}
(async()=>{
 global.fetch=async()=>{throw Error('NETWORK_FORBIDDEN');};
 const results=[];const oldWarn=console.warn;console.warn=()=>{};
 try{for(const n of [1,10,50,100])for(const mode of ['idle','continuous','analyzing','syncing','empty'])results.push(await scenario(n,mode));results.push(await scenario(10,'continuous',2));}finally{console.warn=oldWarn;}
 const output={uncommittedBaseCommit:'1a123f68704f266fee4b19027e30cd2b7d93bcfe',synthetic:true,results};
 const out=path.join(ROOT,'docs/acceptance/pr118-review-20261128');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(EVIDENCE_DIR,'load-remediation.json'),JSON.stringify(output,null,2));
 console.log(JSON.stringify(output,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

