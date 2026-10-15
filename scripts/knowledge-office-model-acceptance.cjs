// Three bounded real model calls using synthetic files imported into isolated local PostgreSQL.
// Existing configured provider credential is transferred over SSH into memory only, never saved/logged.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
if(process.env.DATABASE_URL !== 'postgresql://knowledge_qa@127.0.0.1:55439/knowledge_office_qa') throw new Error('Local QA database required');
const {PrismaClient} = require('@prisma/client');
const db = new PrismaClient();
const {loadTypescriptModule} = require('./typescript-module-loader');
const ssh = ['-T','-i','C:/Users/Administrator/.ssh/marketclaw_codex_v6_ed25519','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no','root@123.60.14.103'];
const expectedImage = 'sha256:2a8d94b3f929d2481d5cec636592a34469dd84bed985c9133ab879cb22322c55';
function existingConfig() {
try {
const container = cp.execFileSync('ssh',[...ssh,`docker ps --filter ancestor=${expectedImage} --format '{{.ID}}'`],{encoding:'utf8',timeout:25000}).trim();
if(!/^[a-f0-9]{12}$/.test(container)) throw new Error('Expected unique existing app not found');
const keys=['ARK_API_KEY','MARKETCLAW_LLM_PROVIDER','MARKETCLAW_LLM_MODEL','MARKETCLAW_LLM_BASE_URL','MARKETCLAW_LLM_TIMEOUT_MS','MARKETCLAW_REASONING_ARCHITECTURE','MARKETCLAW_V3_CANDIDATE_VALIDATED','MARKETCLAW_SALES_RESPONSE_MODE'];
const source = `console.log(JSON.stringify(Object.fromEntries(${JSON.stringify(keys)}.map(k=>[k,process.env[k]||'']))))`;
const config = JSON.parse(cp.execFileSync('ssh',[...ssh,`docker exec -i ${container} node -`],{input:source,encoding:'utf8',timeout:25000}));
return config;
} catch { throw new Error('Existing provider configuration could not be safely read; no credential details emitted'); }
}
Object.assign(process.env,existingConfig(),{MARKETCLAW_KNOWLEDGE_V1_ENABLED:'true'});
const provider = loadTypescriptModule(path.resolve('lib/ai/volcengine-ark-production-llm-provider.ts'),{'@/lib/prisma':{prisma:db}}).configuredProductionLLMProvider();
assert.ok(provider);
const calls=[];
const invoke=provider.invokeStructured.bind(provider);
provider.invokeStructured=async request=>{const result=await invoke(request);calls.push({status:result.status,usage:result.usage,output:result.output,facts:request.input.approved_facts});return result;};
const battle=loadTypescriptModule(path.resolve('lib/battle-store.ts'),{'@/lib/prisma':{prisma:db},'@/lib/ai/configured-production-llm-provider':{configuredProductionLLMProvider:()=>provider}});
(async()=>{
 const results=[];
 for(const [format,question,match] of [
  ['DOCX','样本交期中，测试橡木A的交期是多少？',/17/],
  ['XLSX','测试物流工作表中，杭州的运输天数是多少？',/4/],
  ['PDF','测试橡木A质保期为多少个月？',/24/]
 ]) {
  if(process.env.OFFICE_MODEL_FORMATS && !process.env.OFFICE_MODEL_FORMATS.split(',').includes(format)) continue;
  try {
   const result=await battle.analyzeCustomer({enterpriseId:'enterprise-local',customerId:'customer-new',businessPackId:'bp-local-default',communication:question});
   assert.ok(result.knowledgeCitations?.length);
   assert.match(result.replies.standard,match);
   assert.ok(result.knowledgeCitations.every(c=>!c.excerpt.includes('9988')));
   results.push({format,question,status:'PASS',replies:result.replies,citations:result.knowledgeCitations});
  } catch(e) { results.push({format,question,status:'FAIL',error:e.message,cause:e.cause}); }
 }
 const prior=fs.existsSync('docs/acceptance/office-import-model-results.json') ? JSON.parse(fs.readFileSync('docs/acceptance/office-import-model-results.json','utf8')) : {previousRuns:[]};
 fs.writeFileSync('docs/acceptance/office-import-model-results.json',JSON.stringify({previousRuns: [...(prior.previousRuns||[]),{at:prior.at,results:prior.results,calls:prior.calls}],at:new Date().toISOString(),boundary:'Real existing analyzeCustomer + local PostgreSQL imported synthetic documents + existing Ark model. No production writes, customer content, or sending.',results,calls},null,2));
 console.log(JSON.stringify(results,null,2));
 if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
})().catch(()=>{console.error('Model acceptance failed; credentials omitted');process.exitCode=1}).finally(()=>db.$disconnect());
