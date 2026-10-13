// One-off isolated acceptance. Real current authorized knowledge + Ark, no customer/chat reads.
// No database/server startup. Identity/customer/database writes are in-memory test fixtures.
const fs = require('node:fs'), cp = require('node:child_process'), path = require('node:path'), assert = require('node:assert/strict');
const realFetch = global.fetch;
const { loadTypescriptModule } = require('../../scripts/typescript-module-loader');
const { harness } = require('../../scripts/manual-wecom-reply.test');
const remote = `const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
(async()=>{const enterpriseId='cmuhz51bl0000ox0rj6jluaqv';
const knowledge=await db.knowledgeSource.findMany({where:{enterpriseId,lifecycle:'imported'},select:{id:true,name:true,type:true,normalizedText:true,contentHash:true,category:true,fileSizeBytes:true}});
const names=['ARK_API_KEY','MARKETCLAW_LLM_PROVIDER','MARKETCLAW_LLM_MODEL','MARKETCLAW_LLM_BASE_URL','MARKETCLAW_LLM_TIMEOUT_MS','MARKETCLAW_REASONING_ARCHITECTURE','MARKETCLAW_V3_CANDIDATE_VALIDATED','MARKETCLAW_SALES_RESPONSE_MODE','MARKETCLAW_KNOWLEDGE_V1_ENABLED'];
console.log(JSON.stringify({knowledge,config:Object.fromEntries(names.map(k=>[k,process.env[k]||'']))}));})().finally(()=>db.$disconnect());`;
async function run() {
 const source = JSON.parse(cp.execFileSync('ssh',['-T','-i','C:/Users/Administrator/.ssh/marketclaw_codex_v6_ed25519','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no','root@123.60.14.103','docker exec -i marketclaw-v145-7dd942a-app-1 node -'],{input:remote,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}));
 assert.ok(source.knowledge.length); Object.assign(process.env, source.config);
 const tenant='isolated-manual-reply', pack='isolated-pack', usage=[], retrieval=[];
 const customer={id:'external-a',enterpriseId:tenant,businessPackId:pack,name:'Isolated acceptance customer',contact:'synthetic',stage:'new',coreNeed:'',obstacle:'',stakeholderRead:'',lastCommunication:'',risk:'',opportunity:'',nextAction:''};
 const store={
   customer:{findFirst:async({where})=>where.enterpriseId===tenant && where.id===customer.id?customer:null},
   businessPack:{findMany:async()=>[{id:pack,enterpriseId:tenant,enabled:true}]},
   knowledgeSource:{findMany:async({where})=>{assert.equal(where.enterpriseId,tenant);retrieval.push({tenant,count:source.knowledge.length});return source.knowledge;}},
   arsenalItem:{findMany:async()=>[]}, replyPhrase:{findMany:async()=>[]}, salesFollowupDraft:{findMany:async()=>[]}, battleRecord:{findMany:async()=>[]},
   aiUsageEvent:{create:async({data})=>{usage.push(data);return data;}}
 };
 const overrides={'@/lib/prisma':{prisma:store},'@/lib/auth-mode':{requireApplicationIdentity:async()=>({enterpriseId:tenant,userId:'isolated-sales',userName:'Isolated tester',role:'sales'})}};
 const providerModule=loadTypescriptModule(path.resolve('lib/ai/volcengine-ark-production-llm-provider.ts'),overrides);
 const provider=providerModule.configuredProductionLLMProvider(process.env,(url,init)=>realFetch(url,{...init,redirect:'error',cache:'no-store'})); assert.ok(provider);
 overrides['@/lib/ai/configured-production-llm-provider']={configuredProductionLLMProvider:()=>provider};
 const route=loadTypescriptModule(path.resolve('app/api/sales/analyze/route.ts'),overrides);
 const h=await harness(); h.panel().onManualMessageChange('精配料是什么？'); await h.settle();
 const pending=h.manualPending(); h.panel().onGenerateManual(); await h.settle();
 const request=h.requests.find(r=>r.url==='/api/sales/analyze').body;
 const response=await route.POST(new Request('http://127.0.0.1/api/sales/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)}));
 const body=await response.json();
 const report={date:new Date().toISOString(),boundary:'Real API handler/retrieval/Ark with current authorized knowledge copied only in memory; synthetic identity/customer/history/in-memory database and React hook transport harness. NOT real browser, clipboard, phone or DataZone acceptance.',httpStatus:response.status,knowledgeCount:source.knowledge.length,retrieval,usage,model:source.config.MARKETCLAW_LLM_MODEL};
 if(!response.ok){report.errorCode=body.code;fs.writeFileSync('docs/acceptance/2026-10-13-manual-reply-real-ark.json',JSON.stringify(report,null,2));throw Error('API_STATUS_'+response.status);}
 pending.resolve(body);await h.settle();assert.equal(h.panel().status,'ready');
 assert.equal(body.smartReply.generationMode,'STANDARD');assert.equal(new Set(Object.values(body.smartReply.customerReply)).size,3);
 assert.ok(body.smartReply.citations.length); assert.ok(usage.some(e=>e.status==='success' && e.knowledgeUsed));
 const edited=h.panel().reply+' 请告诉我您需要配料的部件。';h.panel().onReplyChange(edited);await h.settle();h.panel().onCopy();await h.settle();assert.deepEqual(h.copies,[edited]);
 report.result='REAL_ARK_API_AND_COMPONENT_FLOW_PASS_PHONE_PENDING';report.replies=body.smartReply.customerReply;report.citations=body.smartReply.citations;report.editCopyHandlerPass=true;
 fs.writeFileSync('docs/acceptance/2026-10-13-manual-reply-real-ark.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({result:report.result,httpStatus:response.status,knowledgeCount:source.knowledge.length,citations:body.smartReply.citations.map(c=>({name:c.name,location:c.location})),usage:usage.map(e=>({status:e.status,knowledgeUsed:e.knowledgeUsed,totalTokens:e.totalTokens}))}));
}
run().catch(()=>{console.error('REAL_ACCEPTANCE_FAILED; see sanitized report if present; credentials and source payload not printed');process.exitCode=1;});
