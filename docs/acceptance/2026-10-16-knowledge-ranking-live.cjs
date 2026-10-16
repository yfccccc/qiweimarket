// Bounded local acceptance of the existing route/provider. No production writes,
// customer/history reads, credential files, or customer message sending.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {loadTypescriptModule}=require('../../scripts/typescript-module-loader');
const tenant='cmuhz51bl0000ox0rj6jluaqv';
const queries=['请介绍一下你们的主营产品。','你们主要做什么？','你们有哪些产品？','三阶九法是什么？','无水压贴是什么？','月球仓库在哪里？'];
const output=path.resolve('docs/acceptance/2026-10-16-knowledge-ranking-live.json');
const report={observedAt:new Date().toISOString(),boundary:'Local actual route, retrieval and configured model; enabled enterprise knowledge in memory; unassigned synthetic questions; database/auth adapters isolated. Not production UI acceptance.',retrieval:[],modelCalls:[],results:[]};
let credential='';
async function run(){
  assert.ok(!fs.existsSync(output),'EXISTING_EVIDENCE_MUST_NOT_BE_OVERWRITTEN');
  report.baseCommit=cp.execFileSync('git',['-c','safe.directory=C:/Users/Administrator/Documents/New project 14/marketclaw-knowledge-office','rev-parse','HEAD'],{encoding:'utf8'}).trim();
  report.retrievalSourceHash=crypto.createHash('sha256').update(fs.readFileSync('lib/knowledge/knowledge-mvp.ts')).digest('hex');
  const remote=`const {PrismaClient}=require('@prisma/client'),db=new PrismaClient();
  (async()=>{const data=await db.$transaction(async tx=>{await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');const enterpriseId='${tenant}';
    const enterprise=await tx.enterprise.findUnique({where:{id:enterpriseId},select:{id:true,name:true}});
    const knowledge=await tx.knowledgeSource.findMany({where:{enterpriseId,lifecycle:'imported'},orderBy:{createdAt:'desc'},take:100,select:{id:true,name:true,type:true,normalizedText:true,contentHash:true}});
    const pack=await tx.businessPack.findFirst({where:{enterpriseId,enabled:true},orderBy:{id:'asc'},select:{id:true}});
    return {enterprise,knowledge,pack};},{timeout:20000});
    const names=['ARK_API_KEY','MARKETCLAW_LLM_PROVIDER','MARKETCLAW_LLM_MODEL','MARKETCLAW_LLM_BASE_URL','MARKETCLAW_LLM_TIMEOUT_MS','MARKETCLAW_REASONING_ARCHITECTURE','MARKETCLAW_V3_CANDIDATE_VALIDATED','MARKETCLAW_SALES_RESPONSE_MODE','MARKETCLAW_KNOWLEDGE_V1_ENABLED'];
    console.log(JSON.stringify({...data,config:Object.fromEntries(names.map(k=>[k,process.env[k]||'']))}));
  })().catch(()=>{process.exitCode=1}).finally(()=>db.$disconnect());`;
  const source=JSON.parse(cp.execFileSync('ssh',['-T','-i','C:/Users/Administrator/.ssh/marketclaw_codex_v6_ed25519','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no','root@123.60.14.103','docker exec -i marketclaw-v145-7dd942a-app-1 node -'],{input:remote,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}));
  credential=source.config.ARK_API_KEY;
  assert.equal(source.enterprise.name,'原配精材');assert.ok(source.pack?.id);assert.ok(credential);
  assert.equal(source.config.MARKETCLAW_REASONING_ARCHITECTURE,'v3');assert.equal(source.config.MARKETCLAW_SALES_RESPONSE_MODE,'fast');
  for(const [key,value] of Object.entries(source.config)) if(key!=='ARK_API_KEY') process.env[key]=value;
  report.enterprise=source.enterprise;report.enabledSourceCount=source.knowledge.length;report.model=source.config.MARKETCLAW_LLM_MODEL;
  const usage=[];
  const database={businessPack:{findFirst:async({where})=>{assert.equal(where.enterpriseId,tenant);return source.pack;}},
    customer:{findFirst:async()=>{throw Error('UNASSIGNED_CUSTOMER_HISTORY_READ');}},
    knowledgeSource:{findMany:async({where,orderBy,take})=>{assert.deepEqual(where,{enterpriseId:tenant,lifecycle:'imported'});assert.deepEqual(orderBy,{createdAt:'desc'});assert.equal(take,100);return source.knowledge;}},
    arsenalItem:{findMany:async({where})=>{assert.equal(where.enterpriseId,tenant);assert.equal(where.businessPackId,source.pack.id);return [];}},
    replyPhrase:{findMany:async()=>[]},aiUsageEvent:{create:async({data})=>{usage.push(data);return data;}}};
  const overrides={'@/lib/prisma':{prisma:database}};
  const retrieval=loadTypescriptModule(path.resolve('lib/knowledge/knowledge-mvp.ts'),overrides);
  for(const query of queries) report.retrieval.push({query,hits:await retrieval.retrieveKnowledgeSources(database,tenant,query)});
  const reviewed=JSON.parse(fs.readFileSync('docs/acceptance/2026-10-16-knowledge-ranking-readonly.json','utf8').replace(/^\uFEFF/,''));
  assert.equal(report.retrievalSourceHash,reviewed.sourceHash,'RETRIEVAL_SOURCE_CHANGED');
  for(let i=0;i<3;i++) assert.deepEqual(report.retrieval[i].hits.map(h=>[h.sourceId,h.contentHash,h.location]),reviewed.results[i].hits.map(h=>[h.sourceId,h.contentHash,h.location]),'REVIEWED_SOURCE_CHANGED');
  assert.equal(report.retrieval[0].hits[0].sourceId,'cmv9p6zxd0002pc0rwj2sveck');assert.match(report.retrieval[0].hits[0].location,/第021题/);
  assert.equal(report.retrieval[2].hits[0].sourceId,'cmv9p6zxd0002pc0rwj2sveck');assert.match(report.retrieval[2].hits[0].location,/第021题/);
  assert.equal(report.retrieval[3].hits[0].sourceId,'cmv9rlc78000bpc0r4om0xwuf');
  assert.match(report.retrieval[4].hits[0].excerpt,/无水压贴/);assert.deepEqual(report.retrieval[5].hits,[]);
  for(const r of report.retrieval.slice(0,3)){assert.ok(r.hits.length<=3);assert.ok(!r.hits.some(h=>/尚无正式清单|明细待补/.test(h.excerpt)));}
  console.log(JSON.stringify({stage:'RETRIEVAL_PASS',hits:report.retrieval.map(r=>({query:r.query,sources:r.hits.map(h=>({name:h.name,location:h.location,score:h.score}))}))}));
  const auth=loadTypescriptModule(path.resolve('lib/auth-mode.ts'),overrides);
  overrides['@/lib/auth-mode']={...auth,requireApplicationIdentity:async()=>({enterpriseId:tenant,userId:'isolated-ranking-acceptance',userName:'Isolated acceptance',role:'sales'})};
  const adapter=loadTypescriptModule(path.resolve('lib/ai/volcengine-ark-production-llm-provider.ts'),overrides);
  const provider=adapter.configuredProductionLLMProvider(source.config,(url,init)=>fetch(url,{...init,redirect:'error',cache:'no-store'}));assert.ok(provider);
  const invoke=provider.invokeStructured.bind(provider);
  provider.invokeStructured=async(request,signal)=>{
    assert.ok(report.modelCalls.length<3,'THREE_CALL_LIMIT');assert.equal(request.operation,'FAST_SALES_RESPONSE');
    const allowed=report.retrieval[report.modelCalls.length];assert.equal(request.input.customer_message,allowed.query);assert.deepEqual(request.input.approved_materials,[]);
    assert.equal(request.input.approved_facts.length,allowed.hits.length);
    for(const fact of request.input.approved_facts) assert.ok(allowed.hits.some(h=>h.sourceId===fact.sourceId&&h.excerpt===fact.excerpt),'EXACT_RETRIEVAL_FACT_REQUIRED');
    assert.equal(request.input.safe_reply_drafts,undefined);
    const call={query:allowed.query,operation:request.operation,evidence:request.input.approved_facts};report.modelCalls.push(call);
    const result=await invoke(request,signal);Object.assign(call,{status:result.status,errorCode:result.safeErrorCode,usage:result.usage,replies:result.output?.customer_reply});return result;
  };
  overrides['@/lib/ai/configured-production-llm-provider']={configuredProductionLLMProvider:()=>provider};
  const battle=loadTypescriptModule(path.resolve('lib/battle-store.ts'),overrides);
  overrides['@/lib/battle-store']={...battle,analyzeCustomer:async input=>{try{return await battle.analyzeCustomer(input)}catch(e){report.guardFailure=typeof e.cause==='string'&&/^[A-Z_]+$/.test(e.cause)?e.cause:'UNCLASSIFIED';throw e}}};
  const route=loadTypescriptModule(path.resolve('app/api/sales/analyze/route.ts'),overrides);
  for(const question of queries.slice(0,3)){
    const response=await route.POST(new Request('http://127.0.0.1/api/sales/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId:null,communication:question})}));
    const body=await response.json(),reply=body.smartReply;
    const item={question,httpStatus:response.status,errorCode:body.code,replies:reply?.customerReply,citations:reply?.citations,customerSource:body.analysis?.grounding?.customerSource};report.results.push(item);
    console.log(JSON.stringify({stage:'MODEL_RESULT',...item}));
    assert.equal(response.status,200,'REAL_ROUTE_ACCEPTANCE_FAILED');assert.equal(item.customerSource,'unassigned');assert.equal(reply.customerContext,null);assert.equal(reply.primaryQuestion,question);
    assert.equal(new Set(Object.values(item.replies)).size,3);
    item.lengths=Object.fromEntries(Object.entries(item.replies).map(([mode,text])=>[mode,text.length]));
    for(const [mode,max] of [['short',120],['standard',260],['detailed',520]]) assert.ok(item.lengths[mode]>0&&item.lengths[mode]<=max);
  }
  report.usage=usage.map(e=>({status:e.status,knowledgeUsed:e.knowledgeUsed,knowledgeCount:e.knowledgeCount,totalTokens:e.totalTokens}));
  report.status='REAL_MODEL_LOCAL_ROUTE_PASS_PENDING_BUSINESS_REVIEW';
}
run().catch(e=>{report.status='STOPPED_FAILED';report.failure=typeof e.message==='string'&&/^[A-Z_]+$/.test(e.message)?e.message:'ACCEPTANCE_FAILED';process.exitCode=1;}).finally(()=>{
  const json=JSON.stringify(report,null,2);if(credential&&json.includes(credential)){console.error('REPORT_OUTPUT_BLOCKED');process.exitCode=1;return;}
  if(!fs.existsSync(output))fs.writeFileSync(output,json);console.log(JSON.stringify({status:report.status,failure:report.failure,guardFailure:report.guardFailure,modelCalls:report.modelCalls.length,report:output}));
});
