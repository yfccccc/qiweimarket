/* Synthetic baseline audit: executes the real service and knowledge module.
   Virtual 60-second schedule, 2ms transport latency; not an HTTP/DB capacity benchmark. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'),ts=require('typescript');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
class BoundaryError extends Error { constructor(code){super(code);this.code=code;} }
function load(file,overrides){const mod={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(ROOT,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(id=>Object.hasOwn(overrides,id)?overrides[id]:require(id),mod,mod.exports);return mod.exports;}
const delay=()=>new Promise(r=>setTimeout(r,2));
async function scenario(clients,mode,tabs=1){
 const metrics={clients,mode,tabs,scheduledSeconds:60,requests:0,contactChecks:0,knowledge:0,prepare:0,start:0,result:0,duplicatePrepare:0,duplicateStart:0,failures:0,expectedNoNotification:0,timeouts:0,maxConcurrent:0};
 let active=0,totalMs=0,notification=null,message=1;
 const jobs=[],seenPrepare=new Set(),seenStart=new Set();
 const match=(r,w)=>Object.entries(w).every(([k,v])=>v&&typeof v==='object'&&!(v instanceof Date)?('lt'in v?r[k]<v.lt:'gt'in v?r[k]>v.gt:false):r[k]===v);
 const prisma={
  knowledgeSource:{findMany:async()=>[{id:'source',enterpriseId:'tenant',name:'source',type:'text',normalizedText:'synthetic',contentHash:hash('synthetic'),updatedAt:new Date(0)}]},
  wecomEmployeeBinding:{findMany:async()=>[{suiteId:'suite',corpId:'corp',wecomUserId:'member'}]},
  customer:{findFirst:async({where})=>where.enterpriseId==='tenant'&&where.id===where.wecomExternalUserId?{id:where.id}:null},
  wecomSmartReplyResult:{
   findFirst:async({where})=>[...jobs].reverse().find(r=>match(r,where))||null,
   upsert:async({create})=>{let row=jobs.find(r=>['enterpriseId','customerId','conversationScope','messageId'].every(k=>r[k]===create[k]));if(!row){row={id:'r'+jobs.length,createdAt:new Date(),...create};jobs.push(row);}return {...row};},
   updateMany:async({where,data})=>{const rows=jobs.filter(r=>match(r,where));rows.forEach(r=>Object.assign(r,data));return {count:rows.length};}
  },
  wecomDataZoneNotification:{
   findFirst:async({where})=>notification&&match(notification,where)?{...notification}:null,
   updateMany:async({where,data})=>{if(notification&&match(notification,where)){Object.assign(notification,data);return {count:1};}return {count:0};}
  }
 };
 const client={
  DATAZONE_REPLY_CONTRACT:'three-strategy-v4',DATAZONE_ABILITIES:{knowledge:'knowledge',prepare:'prepare',start:'start',result:'result'},DataZoneError:BoundaryError,
  opaqueHash:hash,safeDataZoneError:e=>e.code||'UNEXPECTED',assertDataZoneAvailable:async()=>{},dataZoneConfiguration:()=>({modelAbilityId:'synthetic'}),
  decryptDataZoneSecretKey:()=> 'synthetic',parsePreparedMessages:x=>x,parseAnalysis:x=>x.analysis?{status:'ready',analysis:x.analysis}:x,
  callDataZoneProgram:async(corp,ability,input)=>{
   metrics[ability]++;await delay();
   if(ability==='knowledge')return {status:'KNOWLEDGE_READY',knowledge_revision:input.knowledge_revision,kb_id:'kb'};
   if(ability==='prepare'){
    const key=notification.id+':'+input.external_userid;
    if(seenPrepare.has(key))metrics.duplicatePrepare++;seenPrepare.add(key);
    if(mode==='syncing')return {status:'SYNCING'};
    if(mode==='empty')return [];
    return [{msgid:input.external_userid+'-'+message,send_time:message}];
   }
   if(ability==='start'){if(seenStart.has(input.operation_id))metrics.duplicateStart++;seenStart.add(input.operation_id);return {status:'ANALYSIS_STARTED',jobid:input.operation_id};}
   if(mode==='analyzing')return {status:'pending'};
   return {status:'ready',analysis:{reply_options:['稳妥回应','价值沟通','推进下一步'].map(level=>({level,text:'synthetic',status:'ready',source_refs:[{source_id:'source',content_hash:hash('synthetic')}]}))}};
  }
 };
 const overrides={'@/lib/prisma':{prisma},'@/lib/wecom/datazone-client':client,'@/lib/knowledge/knowledge-mvp':{knowledgeMvpEnabled:()=>true},'@/lib/wecom/provider-client':{getVerifiedExternalContact:async()=>{metrics.contactChecks++;await delay();}},'@/lib/wecom/configuration':{configuredSuiteId:()=> 'suite'},'@/lib/wecom/secret-store':{decryptWecomCredential:()=> 'synthetic'},'@/lib/sales/api-error':{SalesFlowError:BoundaryError}};
 overrides['@/lib/wecom/datazone-knowledge']=load('lib/wecom/datazone-knowledge.ts',overrides);
 // Two independent service module instances share the synthetic atomic store.
 const services=[load('lib/sales/current-conversation-reply.ts',overrides),load('lib/sales/current-conversation-reply.ts',overrides)];
 process.env.WECOM_DATAZONE_PILOT_JSON=JSON.stringify({enterpriseId:'tenant',userId:'user',suiteId:'suite',corpId:'corp',agentId:'agent',wecomUserId:'member'});
 const invoke=async(i,t)=>{metrics.requests++;active++;metrics.maxConcurrent=Math.max(active,metrics.maxConcurrent);const start=performance.now();try{
  await services[t%2].currentConversationReply({enterpriseId:'tenant',userId:'user',role:'sales'},{customerId:'c'+i,externalUserId:'c'+i});
 }catch(e){if(e.code==='DATAZONE_NO_NOTIFICATION')metrics.expectedNoNotification++;else {metrics.failures++;if(/TIMEOUT/.test(e.code))metrics.timeouts++;}}finally{totalMs+=performance.now()-start;active--;}};
 const rounds=mode==='analyzing'?50:12;
 for(let round=0;round<rounds;round++){
  if(mode!=='idle'&&(!notification||(mode==='continuous'&&round%4===0))){message++;notification={id:'n'+message,enterpriseId:'tenant',corpId:'corp',status:'pending',receivedAt:new Date(),claimedAt:null,notifyIdCiphertext:'synthetic'};}
  await Promise.all(Array.from({length:clients*tabs},(_,i)=>invoke(Math.floor(i/tabs),i%tabs)));
 }
 metrics.averageResponseMs=+(totalMs/metrics.requests).toFixed(3);metrics.failureRate=metrics.failures/metrics.requests;metrics.timeoutRate=metrics.timeouts/metrics.requests;metrics.analysisRows=jobs.length;
 metrics.frontendRequestsPerVirtualMinute=metrics.requests;metrics.dataZoneCallsPerVirtualMinute=metrics.knowledge+metrics.prepare+metrics.start+metrics.result;
 metrics.wecomContactCallsPerVirtualMinute=metrics.contactChecks;
 // Provider pagination/token/permission and actual network capacity are intentionally not fabricated.
 metrics.measurementScope='service calls with synthetic transport and atomic memory storage; excludes token/auth overhead; no real PostgreSQL';
 assert.equal(metrics.duplicateStart,0);assert.equal(metrics.failures,0);
 return metrics;
}
(async()=>{
 global.fetch=async()=>{throw Error('NETWORK_FORBIDDEN');};
 const results=[];const oldWarn=console.warn;console.warn=()=>{};
 try{for(const n of [1,10,50,100])for(const mode of ['idle','continuous','analyzing','syncing','empty'])results.push(await scenario(n,mode));results.push(await scenario(10,'continuous',2));}finally{console.warn=oldWarn;}
 const output={baselineCommit:'1a123f68704f266fee4b19027e30cd2b7d93bcfe',synthetic:true,results};
 const out=path.join(ROOT,'docs/acceptance/pr118-review-20261128');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'load-baseline.json'),JSON.stringify(output,null,2));
 console.log(JSON.stringify(output,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

