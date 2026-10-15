// Bounded local route + real model acceptance. No production writes, customer/chat
// reads, saved credentials, browser substitution or automatic message sending.
const fs = require('node:fs'), cp = require('node:child_process'), path = require('node:path'), assert = require('node:assert/strict');
const { loadTypescriptModule } = require('../../scripts/typescript-module-loader');
const remote = `const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
(async()=>{const enterpriseId='cmuhz51bl0000ox0rj6jluaqv';
const knowledge=await db.knowledgeSource.findMany({where:{enterpriseId,lifecycle:'imported'},select:{id:true,name:true,type:true,normalizedText:true,contentHash:true,category:true,fileSizeBytes:true}});
const names=['ARK_API_KEY','MARKETCLAW_LLM_PROVIDER','MARKETCLAW_LLM_MODEL','MARKETCLAW_LLM_BASE_URL','MARKETCLAW_LLM_TIMEOUT_MS','MARKETCLAW_REASONING_ARCHITECTURE','MARKETCLAW_V3_CANDIDATE_VALIDATED','MARKETCLAW_SALES_RESPONSE_MODE','MARKETCLAW_KNOWLEDGE_V1_ENABLED'];
console.log(JSON.stringify({knowledge,config:Object.fromEntries(names.map(k=>[k,process.env[k]||'']))}));})().finally(()=>db.$disconnect());`;
const report = { date: new Date().toISOString(), boundary: 'Local actual route/retrieval/real Ark; approved current enterprise knowledge in memory; isolated identity, customer and database doubles. NOT production UI acceptance.', results: [] };
let credential = '';
function safeReport(value, secret) {
  const text = JSON.stringify(value,null,2);
  if (secret && text.includes(secret)) throw Error('CREDENTIAL_IN_REPORT_BLOCKED');
  return text;
}
async function run() {
  report.stage='READ_APPROVED_KNOWLEDGE';
  const source = JSON.parse(cp.execFileSync('ssh', ['-T','-i','C:/Users/Administrator/.ssh/marketclaw_codex_v6_ed25519','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no','root@123.60.14.103','docker exec -i marketclaw-v146-58db28a-app-1 node -'], { input: remote, encoding: 'utf8', timeout: 30000, stdio: ['pipe','pipe','pipe'] }));
  assert.ok(source.knowledge.length); credential=source.config.ARK_API_KEY;
  report.stage='LOCAL_ROUTE_AND_MODEL';
  for (const [key,value] of Object.entries(source.config)) if (key !== 'ARK_API_KEY') process.env[key]=value;
  report.knowledgeCount = source.knowledge.length; report.model = source.config.MARKETCLAW_LLM_MODEL;
  const enterpriseId='isolated-sales-clarity', pack='isolated-sales-pack';
  const usage=[];
  const database={
    businessPack:{findFirst:async({where})=>{assert.equal(where.enterpriseId,enterpriseId);return {id:pack};}},
    customer:{findFirst:async()=>{throw Error('UNASSIGNED_CUSTOMER_MUST_NOT_READ_CUSTOMER');}},
    knowledgeSource:{findMany:async({where})=>{assert.equal(where.enterpriseId,enterpriseId);return source.knowledge;}},
    arsenalItem:{findMany:async({where})=>{assert.equal(where.enterpriseId,enterpriseId);return [];}},
    replyPhrase:{findMany:async()=>[]},
    aiUsageEvent:{create:async({data})=>{usage.push(data);return data;}}
  };
  const overrides={'@/lib/prisma':{prisma:database},'@/lib/auth-mode':{requireApplicationIdentity:async()=>({enterpriseId,userId:'isolated-sales',userName:'Isolated',role:'sales'})}};
  const providerModule=loadTypescriptModule(path.resolve('lib/ai/volcengine-ark-production-llm-provider.ts'),overrides);
  const provider=providerModule.configuredProductionLLMProvider(source.config, (url,init)=>fetch(url,{...init,redirect:'error',cache:'no-store'})); assert.ok(provider);
  overrides['@/lib/ai/configured-production-llm-provider']={configuredProductionLLMProvider:()=>provider};
  const route=loadTypescriptModule(path.resolve('app/api/sales/analyze/route.ts'),overrides);
  const questions=process.argv.slice(2);
  assert.ok(questions.length>0 && questions.length<=5);
  for (const question of questions) {
    const response=await route.POST(new Request('http://127.0.0.1/api/sales/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId:null,communication:question})}));
    const body=await response.json();
    const item={question,httpStatus:response.status,errorCode:body.code,replies:body.smartReply?.customerReply,citations:body.smartReply?.citations?.map(c=>({sourceId:c.sourceId,name:c.name,location:c.location})),customerSource:body.analysis?.grounding?.customerSource,original:body.smartReply?.primaryQuestion};
    report.results.push(item);
    if (!response.ok) throw Error('MODEL_ACCEPTANCE_FAILED');
    assert.equal(item.original,question);assert.equal(item.customerSource,'unassigned');assert.equal(body.smartReply.customerContext,null);
    assert.equal(new Set(Object.values(item.replies)).size,3);
  }
  report.usage=usage.map(e=>({status:e.status,knowledgeUsed:e.knowledgeUsed,knowledgeCount:e.knowledgeCount,totalTokens:e.totalTokens}));
  report.status='REAL_MODEL_LOCAL_ROUTE_PASS';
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
    fs.writeFileSync('docs/acceptance/2026-10-15-sales-fact-clarity-real-ark.json',text);
    console.log(text);
  } catch { console.error('REPORT_OUTPUT_BLOCKED');process.exitCode=1; }
});
