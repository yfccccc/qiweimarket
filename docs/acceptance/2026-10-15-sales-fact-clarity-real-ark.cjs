// Bounded local route + real model acceptance. No production writes, customer/chat
// reads, saved credentials, browser substitution or automatic message sending.
const fs = require('node:fs'), cp = require('node:child_process'), path = require('node:path'), assert = require('node:assert/strict');
const { loadTypescriptModule } = require('../../scripts/typescript-module-loader');
const outlineOnly=process.env.SALES_OUTLINE_ONLY==='true';
const taxOnly=process.env.SALES_TAX_ONLY==='true';
const finalFour=process.env.SALES_FINAL_FOUR==='true';
const mechanismOnly=finalFour||process.env.SALES_MECHANISM_ONLY==='true';
const preflight=mechanismOnly?JSON.parse(fs.readFileSync('docs/acceptance/2026-10-16-reply-mechanism-preflight.json','utf8')):null;
if(finalFour){const selected=[preflight[0],preflight[4],preflight[6],preflight[7]];selected[0]={...selected[0],question:'三阶九法中的选、稳、配分别有什么含义和价值，与实际生产工艺流程有什么区别？'};preflight.splice(0,preflight.length,...selected);}
const remote = `const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
(async()=>{const enterpriseId='cmuhz51bl0000ox0rj6jluaqv';
let knowledge=await db.knowledgeSource.findMany({where:{enterpriseId,lifecycle:'imported'},orderBy:{createdAt:'desc'},take:100,select:{id:true,name:true,type:true,normalizedText:true,contentHash:true,category:true,fileSizeBytes:true}});
if (${taxOnly}) knowledge=knowledge.map(k=>({...k,normalizedText:k.normalizedText.split(/\\n+/).filter(p=>/含税|税率|开票|付款|预付|定金/.test(p)).join("\\n").slice(0,1200)})).filter(k=>k.normalizedText).slice(0,2);
const pack=await db.businessPack.findFirst({where:{enterpriseId,enabled:true},orderBy:{id:'asc'},select:{id:true}});
const arsenal=!${taxOnly}&&!${outlineOnly}&&!${mechanismOnly}&&pack?await db.arsenalItem.findMany({where:{enterpriseId,businessPackId:pack.id,status:'published',sourceAssetId:null},select:{id:true,title:true,category:true,description:true,script:true,contentJson:true}}):[];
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
  if(mechanismOnly){assert.equal(process.env.SALES_MECHANISM_APPROVED,'true');assert.deepEqual(process.argv.slice(2),preflight.map(p=>p.question));assert.equal(preflight.length,finalFour?4:9);assert.equal(taxOnly||outlineOnly,false);assert.notEqual(process.env.SALES_FOLLOWUP_ACCEPTANCE,'true');}
  if(finalFour && fs.existsSync('docs/acceptance/2026-10-16-reply-final-four-real-ark.json')) assert.ok(JSON.parse(fs.readFileSync('docs/acceptance/2026-10-16-reply-final-four-real-ark.json','utf8')).runs.every(r=>r.stage==='READ_APPROVED_KNOWLEDGE'&&!r.modelCalls),'FINAL_FOUR_ALREADY_EXECUTED');
  report.stage='READ_APPROVED_KNOWLEDGE';
  const source = JSON.parse(cp.execFileSync('ssh', ['-T','-i','C:/Users/Administrator/.ssh/marketclaw_codex_v6_ed25519','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no','root@123.60.14.103','docker exec -i marketclaw-v145-7dd942a-app-1 node -'], { input: remote, encoding: 'utf8', timeout: 30000, stdio: ['pipe','pipe','pipe'] }));
  assert.ok(source.knowledge.length); credential=source.config.ARK_API_KEY;
  if(mechanismOnly){
    assert.equal(source.config.MARKETCLAW_LLM_MODEL,'doubao-seed-2-0-lite-260215');
    for(const hit of preflight.flatMap(p=>p.citations)) assert.ok(source.knowledge.some(r=>r.id===hit.sourceId&&r.contentHash===hit.contentHash),'SOURCE_CHANGED_STOP');
    report.approvedScope='Nine approved questions, preflight-reviewed retrieved business snippets only; no customer identity, chats, internal customer management, V8, material contents or production writes. Full source structure retained locally for actual retrieval positions.';
  }
  if(taxOnly){ assert.equal(source.config.MARKETCLAW_LLM_MODEL,'doubao-seed-2-0-lite-260215'); assert.equal(process.argv[2],'这个价格含税吗，先付一部分行不行？'); assert.equal(process.argv.length,3); assert.notEqual(process.env.SALES_FOLLOWUP_ACCEPTANCE,'true'); report.approvedScope='Tax/payment excerpts only, at most two sources/1200 chars each; no chats, customer identity, V8 or materials'; }
  if(outlineOnly){
    assert.equal(source.config.MARKETCLAW_LLM_MODEL,'doubao-seed-2-0-lite-260215');
    assert.deepEqual(process.argv.slice(2),['什么是三阶九法？','三阶九法能给客户带来什么价值？','三阶九法具体工艺如何执行？']);
    assert.notEqual(process.env.SALES_FOLLOWUP_ACCEPTANCE,'true');
    const hits=JSON.parse(fs.readFileSync('docs/acceptance/2026-10-16-three-stage-retrieval-after.json','utf8')).slice(0,3).flatMap(r=>r.citations);
    source.knowledge=source.knowledge.filter(row=>hits.some(h=>h.sourceId===row.id&&h.contentHash===row.contentHash)).map(row=>({...row,normalizedText:[...new Set(hits.filter(h=>h.sourceId===row.id).map(h=>h.excerpt))].join('\n\n')}));
    assert.ok(source.knowledge.some(r=>r.id==='cmv9rlc78000bpc0r4om0xwuf'));
    report.approvedScope='Three approved questions; uploaded outline and matching existing excerpts only; no chats/customer identity/V8/materials/production writes';
  }
  if(finalFour){report.approvedScope=report.approvedScope.replace('Nine approved','Four approved');report.sourceCommit=cp.execFileSync('git',['-c','safe.directory=C:/Users/Administrator/Documents/New project 14/marketclaw-knowledge-office','rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(report.sourceCommit,'2939091e067661e7d5803d709a8f27ae75c3fd9c');}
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
  provider.invokeStructured=async(request,signal)=>{
    if(taxOnly) assert.equal(report.modelCalls.length,0,'ONE_APPROVED_MODEL_CALL_ONLY');
    if(outlineOnly) assert.ok(report.modelCalls.length<3,'THREE_APPROVED_CALLS_ONLY');
    if(mechanismOnly){
      assert.ok(report.modelCalls.length<(finalFour?4:9),'APPROVED_CALL_LIMIT');
      assert.equal(request.operation,'FAST_SALES_RESPONSE');
      const allowed=preflight.find(p=>p.question===request.input.customer_message);assert.ok(allowed);
      assert.deepEqual(request.input.approved_materials,[]);
      for(const fact of request.input.approved_facts){assert.ok(allowed.citations.some(c=>c.sourceId===fact.sourceId&&c.excerpt===fact.excerpt),'UNAPPROVED_EXCERPT_STOP');assert.doesNotMatch(fact.excerpt,/仅供内部|带教|30家核心客户/,'INTERNAL_CONTENT_STOP');}
    }
    const response=await invoke(request,signal);report.modelCalls.push({operation:request.operation,status:response.status,errorCode:response.safeErrorCode,usage:response.usage,replies:response.output?.customer_reply,evidence:mechanismOnly?request.input.approved_facts:undefined});return response;
  };
  overrides['@/lib/ai/configured-production-llm-provider']={configuredProductionLLMProvider:()=>provider};
  const battle=loadTypescriptModule(path.resolve('lib/battle-store.ts'),overrides);
  overrides['@/lib/battle-store']={...battle,analyzeCustomer:async input=>{try{return await battle.analyzeCustomer(input);}catch(e){report.guardFailure=typeof e.cause==='string'&&/^[A-Z_]+$/.test(e.cause)?e.cause:'UNCLASSIFIED';throw e;}}};
  const route=loadTypescriptModule(path.resolve('app/api/sales/analyze/route.ts'),overrides);
  const questions=process.argv.slice(2);
  assert.ok(questions.length>0 && questions.length<=(mechanismOnly?9:5));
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
    const file=finalFour?'docs/acceptance/2026-10-16-reply-final-four-real-ark.json':mechanismOnly?'docs/acceptance/2026-10-16-reply-mechanism-real-ark.json':'docs/acceptance/2026-10-15-sales-fact-clarity-real-ark.json';
    const prior=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
    fs.writeFileSync(file,safeReport({runs:[...(prior?(prior.runs||[prior]):[]),report]},credential));
    console.log(text);
  } catch { console.error('REPORT_OUTPUT_BLOCKED');process.exitCode=1; }
});
