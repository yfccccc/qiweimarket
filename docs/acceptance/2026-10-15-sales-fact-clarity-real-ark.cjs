// Bounded local route + real model acceptance. No production writes, customer/chat
// reads, saved credentials, browser substitution or automatic message sending.
const fs = require('node:fs'), cp = require('node:child_process'), path = require('node:path'), assert = require('node:assert/strict');
const { loadTypescriptModule } = require('../../scripts/typescript-module-loader');
const taxOnly=process.env.SALES_TAX_ONLY==='true';
const remote = `const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
(async()=>{const enterpriseId='cmuhz51bl0000ox0rj6jluaqv';
let knowledge=await db.knowledgeSource.findMany({where:{enterpriseId,lifecycle:'imported'},select:{id:true,name:true,type:true,normalizedText:true,contentHash:true,category:true,fileSizeBytes:true}});
if (${taxOnly}) knowledge=knowledge.map(k=>({...k,normalizedText:k.normalizedText.split(/\\n+/).filter(p=>/含税|税率|开票|付款|预付|定金/.test(p)).join("\\n").slice(0,1200)})).filter(k=>k.normalizedText).slice(0,2);
const pack=await db.businessPack.findFirst({where:{enterpriseId,enabled:true},orderBy:{id:'asc'},select:{id:true}});
const arsenal=!${taxOnly}&&pack?await db.arsenalItem.findMany({where:{enterpriseId,businessPackId:pack.id,status:'published',sourceAssetId:null},select:{id:true,title:true,category:true,description:true,script:true,contentJson:true}}):[];
const names=['ARK_API_KEY','MARKETCLAW_LLM_PROVIDER','MARKETCLAW_LLM_MODEL','MARKETCLAW_LLM_BASE_URL','MARKETCLAW_LLM_TIMEOUT_MS','MARKETCLAW_REASONING_ARCHITECTURE','MARKETCLAW_V3_CANDIDATE_VALIDATED','MARKETCLAW_SALES_RESPONSE_MODE','MARKETCLAW_KNOWLEDGE_V1_ENABLED'];
console.log(JSON.stringify({knowledge,arsenal,config:Object.fromEntries(names.map(k=>[k,process.env[k]||'']))}));})().finally(()=>db.$disconnect());`;
const report = { date: new Date().toISOString(), boundary: 'Local actual route/retrieval/real Ark; approved current enterprise knowledge in memory; isolated identity, customer and database doubles. NOT production UI acceptance.', results: [] };
let credential = '';
function safeReport(value, secret) {
  const text = JSON.stringify(value,null,2);
  if (secret && text.includes(secret)) throw Error('CREDENTIAL_IN_REPORT_BLOCKED');
  return text;
}
async function run() {
  report.stage='READ_APPROVED_KNOWLEDGE';
  const source = JSON.parse(cp.execFileSync('ssh', ['-T','-i','C:/Users/Administrator/.ssh/marketclaw_codex_v6_ed25519','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no','root@123.60.14.103','docker exec -i marketclaw-v145-7dd942a-app-1 node -'], { input: remote, encoding: 'utf8', timeout: 30000, stdio: ['pipe','pipe','pipe'] }));
  assert.ok(source.knowledge.length); credential=source.config.ARK_API_KEY;
  if(taxOnly){ assert.equal(source.config.MARKETCLAW_LLM_MODEL,'doubao-seed-2-0-lite-260215'); assert.equal(process.argv[2],'这个价格含税吗，先付一部分行不行？'); assert.equal(process.argv.length,3); assert.notEqual(process.env.SALES_FOLLOWUP_ACCEPTANCE,'true'); report.approvedScope='Tax/payment excerpts only, at most two sources/1200 chars each; no chats, customer identity, V8 or materials'; }
  report.stage='LOCAL_ROUTE_AND_MODEL';
  for (const [key,value] of Object.entries(source.config)) if (key !== 'ARK_API_KEY') process.env[key]=value;
  report.knowledgeCount = source.knowledge.length; report.model = source.config.MARKETCLAW_LLM_MODEL;
  const enterpriseId='isolated-sales-clarity', pack='isolated-sales-pack';
  const usage=[];
  const database={
    businessPack:{findFirst:async({where})=>{assert.equal(where.enterpriseId,enterpriseId);return {id:pack};}},
    customer:{findFirst:async()=>{throw Error('UNASSIGNED_CUSTOMER_MUST_NOT_READ_CUSTOMER');}},
    knowledgeSource:{findMany:async({where})=>{assert.equal(where.enterpriseId,enterpriseId);return source.knowledge;}},
    arsenalItem:{findMany:async({where})=>{assert.equal(where.enterpriseId,enterpriseId);assert.equal(where.businessPackId,pack);return source.arsenal.filter(a=>!where.id||where.id.in.includes(a.id)).map(a=>({...a,sourceAssetId:null,relatedStage:null}));}},
    replyPhrase:{findMany:async()=>[]},
    aiUsageEvent:{create:async({data})=>{usage.push(data);return data;}}
  };
  const auth=loadTypescriptModule(path.resolve('lib/auth-mode.ts'),{'@/lib/prisma':{prisma:database}});
  const overrides={'@/lib/prisma':{prisma:database},'@/lib/auth-mode':{...auth,requireApplicationIdentity:async()=>({enterpriseId,userId:'isolated-sales',userName:'Isolated',role:'sales'})}};
  const providerModule=loadTypescriptModule(path.resolve('lib/ai/volcengine-ark-production-llm-provider.ts'),overrides);
  const provider=providerModule.configuredProductionLLMProvider(source.config, (url,init)=>fetch(url,{...init,redirect:'error',cache:'no-store'})); assert.ok(provider);
  report.modelCalls=[];report.availableMaterials=source.arsenal.length;
  const invoke=provider.invokeStructured.bind(provider);
  provider.invokeStructured=async(request,signal)=>{if(taxOnly) assert.equal(report.modelCalls.length,0,'ONE_APPROVED_MODEL_CALL_ONLY');const response=await invoke(request,signal);report.modelCalls.push({operation:request.operation,status:response.status,errorCode:response.safeErrorCode,usage:response.usage,replies:response.output?.customer_reply});return response;};
  overrides['@/lib/ai/configured-production-llm-provider']={configuredProductionLLMProvider:()=>provider};
  const battle=loadTypescriptModule(path.resolve('lib/battle-store.ts'),overrides);
  overrides['@/lib/battle-store']={...battle,analyzeCustomer:async input=>{try{return await battle.analyzeCustomer(input);}catch(e){report.guardFailure=typeof e.cause==='string'&&/^[A-Z_]+$/.test(e.cause)?e.cause:'UNCLASSIFIED';throw e;}}};
  const route=loadTypescriptModule(path.resolve('app/api/sales/analyze/route.ts'),overrides);
  const questions=process.argv.slice(2);
  assert.ok(questions.length>0 && questions.length<=5);
  for (const question of questions) {
    const response=await route.POST(new Request('http://127.0.0.1/api/sales/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId:null,communication:question})}));
    const body=await response.json();
    const item={question,httpStatus:response.status,errorCode:body.code,replies:body.smartReply?.customerReply,citations:body.smartReply?.citations?.map(c=>({sourceId:c.sourceId,name:c.name,location:c.location,excerpt:c.excerpt})),materials:body.materials?.map(a=>({id:a.id,title:a.title})),customerSource:body.analysis?.grounding?.customerSource,original:body.smartReply?.primaryQuestion};
    report.results.push(item);
    if (!response.ok) { report.status='MODEL_RESPONSE_REJECTED'; continue; }
    assert.equal(item.original,question);assert.equal(item.customerSource,'unassigned');assert.equal(body.smartReply.customerContext,null);
    assert.equal(new Set(Object.values(item.replies)).size,3);
  }
  if(process.env.SALES_FOLLOWUP_ACCEPTANCE==='true') {
    const {organizeFollowupDraft}=loadTypescriptModule(path.resolve('lib/sales/followup-draft.ts'),overrides);
    report.followup=await organizeFollowupDraft({sourceText:'客户原话：我有个急单，三天可以见过吗？\nAI判断（待核实）：时间含义不明确。\nAI建议回复（未确认发送）：您说的三天具体是见面还是其他事项？\n建议下一步（未执行）：核实具体事项。\n实际沟通结果尚未填写，不得把上述建议当作已执行的沟通或客户已确认的事实。',customer:{name:'隔离验收客户',currentStageId:'stage-a',nextAction:''},stages:[{id:'stage-a',label:'待确认'}],provider});
    assert.equal(report.followup.mode,'ai');assert.equal(report.followup.actionTaken,'');
    report.followupSaved=false;
  }
  report.usage=usage.map(e=>({status:e.status,knowledgeUsed:e.knowledgeUsed,knowledgeCount:e.knowledgeCount,totalTokens:e.totalTokens}));
  report.status=report.status||'REAL_MODEL_LOCAL_ROUTE_PASS';
}
module.exports={safeReport};
if(require.main===module) run().catch(error=>{
  report.status='STOPPED_FAILED';process.exitCode=1;
  report.errorCode=typeof error.code==='string' && /^[A-Z_]+$/.test(error.code)?error.code:'ACCEPTANCE_FAILED';
  const stderr=String(error.stderr||'');
  report.failureCategory=/No such container/.test(stderr)?'CONTAINER_NOT_FOUND':/Permission denied|UNPROTECTED PRIVATE KEY/.test(stderr)?'SSH_ACCESS_DENIED':/Cannot find module/.test(stderr)?'REMOTE_MODULE_MISSING':/timed out/.test(stderr)?'TIMEOUT':'DETAIL_NOT_EXPOSED';
}).finally(()=>{
  try {
    const text=safeReport(report,credential);
    const file='docs/acceptance/2026-10-15-sales-fact-clarity-real-ark.json';
    const prior=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
    fs.writeFileSync(file,safeReport({runs:[...(prior?(prior.runs||[prior]):[]),report]},credential));
    console.log(text);
  } catch { console.error('REPORT_OUTPUT_BLOCKED');process.exitCode=1; }
});
