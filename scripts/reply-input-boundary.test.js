// Local provider doubles and recorded evidence only. Never imports a real transport.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {loadTypescriptModule}=require('./typescript-module-loader');
const fast=loadTypescriptModule(path.resolve('lib/ai/fast-sales-runtime.ts'),{'@/lib/prisma':{prisma:{}}});
const report=require('../docs/acceptance/2026-10-16-reply-final-four-real-ark.json');
const run=report.runs.find(r=>r.modelCalls?.length===4);
function prepare(index){return fast.prepareFastSalesContract({facts:[],communication:run.results[index].question,intent:'general',nextAction:'INTERNAL_ONLY_ACTION',judgment:'INTERNAL_ONLY_JUDGMENT',possibility:'INTERNAL_ONLY_OPPORTUNITY',risk:'INTERNAL_ONLY_RISK',replies:run.modelCalls[index].replies,approvedFacts:run.modelCalls[index].evidence,unconfirmedDelivery:index===2});}
test('generation excludes internal recommendations, preserves original evidence and local result fields',async()=>{
 const prepared=prepare(1);let captured;
 const result=await fast.runFastSalesRuntime({prepared,businessPackId:'offline',customerId:'',provider:{providerName:'offline',modelId:'no-network',capabilities:()=>({structuredOutput:true}),invokeStructured:async request=>{captured=request;return {status:'success',usage:{},output:{customer_reply:prepared.replyDrafts,customer_judgment:request.input.approved_customer_judgment,next_action:{action:request.input.approved_next_action},citations:prepared.approvedFacts.map(f=>f.sourceId),recommended_assets:[]}};}}});
 assert.doesNotMatch(JSON.stringify(captured.input),/INTERNAL_ONLY/);
 assert.deepEqual(captured.input.approved_facts,prepared.approvedFacts);
 assert.equal(captured.input.customer_message,prepared.primaryQuestion);
 assert.equal(result.status,'success');assert.deepEqual(result.customerJudgment,prepared.customerJudgment);assert.equal(result.nextAction,prepared.nextAction);
});
test('outline and constraint roles survive to actual generation request without rewriting knowledge',async()=>{
 for(const index of [0,3]){const p=prepare(index);let captured;await fast.runFastSalesRuntime({prepared:p,businessPackId:'offline',customerId:'',provider:{providerName:'offline',modelId:'no-network',capabilities:()=>({structuredOutput:true}),invokeStructured:async request=>{captured=request;return {status:'error',usage:{},safeErrorCode:'OFFLINE_ONLY'};}}});assert.equal(captured.input.knowledge_context[0].role,index===0?'outline':'constraint');assert.deepEqual(captured.input.approved_facts,p.approvedFacts);}
});
test('latest failed outputs reveal category and action errors instead of silently passing',()=>{
 assert.equal(fast.replyQualityFailure(run.modelCalls[0].replies.standard,'standard',prepare(0)),'UNSUPPORTED_EXCLUSIVITY');
 assert.equal(fast.replyQualityFailure(run.modelCalls[0].replies.detailed,'detailed',prepare(0)),'METHOD_SEQUENCE');
 assert.equal(fast.replyQualityFailure(run.modelCalls[2].replies.short,'short',prepare(2)),'MECHANICAL_CLARIFICATION');
 assert.equal(fast.replyQualityFailure(run.modelCalls[3].replies.short,'short',prepare(3)),'UNSUPPORTED_ABSENCE');
});
test('evidence-limited uncertainty remains usable without a promise of action',()=>{
 const p=prepare(3);assert.ok(fast.safeReply('食品级认证尚未确认，需要核实具体产品的认证情况。','short',p,{businessPackId:'offline',customerId:''}));
});
