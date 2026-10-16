// Offline evaluation of saved outputs and synthetic boundary cases. No transport.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {loadTypescriptModule}=require('./typescript-module-loader');
const fast=loadTypescriptModule(path.resolve('lib/ai/fast-sales-runtime.ts'),{'@/lib/prisma':{prisma:{}}});
const run=require('../docs/acceptance/2026-10-16-reply-mechanism-real-ark.json').runs[0];
const modes=['short','standard','detailed'];
function prepared(index){return fast.prepareFastSalesContract({facts:[],communication:run.results[index].question,intent:'general',nextAction:'核实',replies:run.modelCalls[index].replies,approvedFacts:run.modelCalls[index].evidence,unconfirmedDelivery:index===6});}
test('six saved incomplete scenarios are identified for their actual failure, not accepted as new answers',()=>{
  const expected={0:'METHOD_SEQUENCE',1:'METHOD_SEQUENCE',4:'OMITTED_CONDITIONS',6:'MECHANICAL_CLARIFICATION',7:'GENERIC_NON_ANSWER',8:'METHOD_SEQUENCE'};
  for(const [index,reason] of Object.entries(expected)){const p=prepared(+index);assert.ok(modes.some(mode=>fast.replyQualityFailure(p.replyDrafts[mode],mode,p)===reason),`case ${+index+1}: ${reason}`);}
});
test('three saved passing scenarios retain their existing safety validation',()=>{
  for(const index of [2,3,5]){const p=prepared(index);for(const mode of modes){assert.equal(fast.replyQualityFailure(p.replyDrafts[mode],mode,p),null);assert.ok(fast.safeReply(p.replyDrafts[mode],mode,p,{businessPackId:'offline',customerId:''}));}}
});
test('generic method outline distinguishes explanation, negated sequence and actually documented process',()=>{
  const p=fast.prepareFastSalesContract({facts:[],communication:'方法如何执行？',intent:'general',nextAction:'核实',replies:{short:'',standard:'',detailed:''},approvedFacts:[{sourceId:'synthetic',excerpt:'**方法概览**\n**分组**\n1. 核对\n2. 复盘'}]});
  assert.equal(fast.replyQualityFailure('这是两个加工步骤。','short',p),'METHOD_SEQUENCE');
  assert.equal(fast.replyQualityFailure('这是方法提纲，不能当作两个加工步骤。','short',p),null);
  assert.equal(fast.replyQualityFailure('方法包括核对与复盘，具体执行流程尚需确认。','short',p),null);
  p.approvedFacts.push({sourceId:'process',excerpt:'操作步骤：先核对，再复盘。'});
  assert.equal(fast.replyQualityFailure('有两个操作步骤。','short',p),null);
});
test('specific missing information and complete short conditions are not generic non-answers',()=>{
  const p=prepared(4);assert.equal(fast.replyQualityFailure('含税待核实；5000元以内全款，超过可先付50%，付清发货。','short',p),null);
  assert.equal(fast.replyQualityFailure('食品级认证尚未确认，需核对适用产品及正式证书。','short',prepared(7)),null);
  assert.equal(fast.replyQualityFailure('您说的三天，是指见面、看样还是交货？','short',prepared(6)),null);
});
test('recorded rejected output follows existing guarded failure path with specific reason and no retry',async()=>{
  let calls=0;const p=prepared(4);
  const result=await fast.runFastSalesRuntime({prepared:p,businessPackId:'offline',customerId:'',provider:{providerName:'saved-output-only',modelId:'no-network',capabilities:()=>({structuredOutput:true}),invokeStructured:async()=>{calls++;return {status:'success',usage:{},output:{customer_reply:p.replyDrafts,customer_judgment:{},next_action:{},recommended_assets:[],citations:[]}};}}});
  assert.equal(calls,1);assert.equal(result.customerReply,null);assert.equal(result.safeErrorCode,'FAST_RESPONSE_GUARD_OMITTED_CONDITIONS');assert.equal(result.retryCount,0);
});
