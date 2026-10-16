// Offline saved responses and isolated route doubles only; no network transport.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {loadTypescriptModule}=require('./typescript-module-loader');
const fast=loadTypescriptModule(path.resolve('lib/ai/fast-sales-runtime.ts'),{'@/lib/prisma':{prisma:{}}});
const run=require('../docs/acceptance/2026-10-16-reply-business-final-two-real-ark.json').runs.find(r=>r.modelCalls?.length===2);
const prepare=()=>fast.prepareFastSalesContract({facts:[],communication:run.results[1].question,intent:'general',nextAction:'联系负责人',replies:run.modelCalls[1].replies,approvedFacts:run.modelCalls[1].evidence});
test('all three saved certification outputs expose unsupported action state',()=>{
 const p=prepare();
 for(const mode of ['short','standard','detailed']) assert.match(fast.replyQualityFailure(p.replyDrafts[mode],mode,p),/^UNCONFIRMED_(COMPLETED_ACTION|ACTION_STATE)$/);
});
test('completed and ongoing service claims require affirmative evidence for the whole clause',()=>{
 const p=prepare();
 for(const claim of ['我们已经对接负责人','我们已经帮您对接负责人','我们已安排同事','我们已联系负责人','我们正在核实','我们正在处理','相关人员已在跟进']) {
   assert.ok(fast.replyQualityFailure(claim,'standard',p),claim);
   const supported={...p,approvedFacts:[{sourceId:'isolated-confirmed-event',excerpt:claim+'。'}]};
   assert.equal(fast.replyQualityFailure(claim,'standard',supported),null,claim);
   for(const excerpt of ['风险边界：'+claim,'如果'+claim+'，请核实。','尚未确认'+claim+'。','其他企业：'+claim+'。']) assert.ok(fast.replyQualityFailure(claim,'standard',{...p,approvedFacts:[{sourceId:'not-current-event',excerpt}]}));
 }
});
test('willingness, questions, conditional and negative states are not asserted execution',()=>{
 const p=prepare();
 for(const text of ['我帮您核实。','我们尽快联系相关人员确认。','确认后尽快回复您。','可以先协调核对具体情况。','是否已经对接负责人？','如果已经对接负责人，请核实。','尚未联系负责人。','我们没有正在处理该事项。']) assert.equal(fast.replyQualityFailure(text,'standard',p),null,text);
 p.nextAction='我们已经对接负责人';p.facts=['我们已经对接负责人'];
 assert.equal(fast.replyQualityFailure('我们已经对接负责人','standard',p),'UNCONFIRMED_COMPLETED_ACTION');
});
test('saved unsafe generation returns explicit failure, no replacement and no retry',async()=>{
 const p=prepare();let calls=0;
 const result=await fast.runFastSalesRuntime({prepared:p,businessPackId:'offline',customerId:'',provider:{providerName:'offline',modelId:'recorded-only',capabilities:()=>({structuredOutput:true}),invokeStructured:async()=>{calls++;return {status:'success',usage:{},output:{customer_reply:p.replyDrafts,customer_judgment:{},next_action:{},recommended_assets:[],citations:p.approvedFacts.map(f=>f.sourceId)}};}}});
 assert.equal(calls,1);assert.equal(result.status,'guard_blocked');assert.equal(result.customerReply,null);assert.equal(result.retryCount,0);assert.equal(result.safeErrorCode,'FAST_RESPONSE_GUARD_UNCONFIRMED_COMPLETED_ACTION');
});
test('actual route exposes action-specific employee error without customer reply',async()=>{
 let cause='FAST_RESPONSE_GUARD_UNCONFIRMED_COMPLETED_ACTION';
 const auth=loadTypescriptModule(path.resolve('lib/auth-mode.ts'),{'@/lib/prisma':{prisma:{}}});
 const route=loadTypescriptModule(path.resolve('app/api/sales/analyze/route.ts'),{'@/lib/auth-mode':{...auth,requireApplicationIdentity:async()=>({enterpriseId:'offline',userId:'offline',role:'sales'})},'@/lib/battle-store':{analyzeCustomer:async()=>{throw new Error('blocked',{cause});}},'@/lib/ai/usage-ledger':{runWithAiUsageContext:async(_,fn)=>fn()},'@/lib/prisma':{prisma:{}}});
 for(cause of ['FAST_RESPONSE_GUARD_UNCONFIRMED_COMPLETED_ACTION','FAST_RESPONSE_GUARD_UNCONFIRMED_ACTION_STATE']) {
 const response=await route.POST(new Request('http://localhost/api/sales/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({communication:'有食品级认证吗？',customerId:null})}));const body=await response.json();
 assert.equal(response.status,503);assert.match(body.error,/未经证实.*未生成可发送回复/);assert.equal(body.smartReply,undefined);
 }
});
