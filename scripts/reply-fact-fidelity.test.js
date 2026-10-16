// Offline source/formatter and provider-contract checks, not model acceptance.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {loadTypescriptModule}=require('./typescript-module-loader');
const overrides={'@/lib/prisma':{prisma:{}}};
const fast=loadTypescriptModule(path.resolve('lib/ai/fast-sales-runtime.ts'),overrides);
const formatting=loadTypescriptModule(path.resolve('lib/internal-metadata-guard.ts'),overrides);
const modes=['short','standard','detailed'];
const fixtures=[
  {question:'有哪些处理方式？',fact:'处理方式可选检修或校准。',answer:'处理方式可选检修或校准。'},
  {question:'服务包含什么？',fact:'服务包含登记和复核。',answer:'服务包含登记和复核。'},
  {question:'什么时候可以启动？',fact:'只有双方确认范围后才可以启动。',answer:'只有双方确认范围后才可以启动。'},
  {question:'方案适用哪些对象？',fact:'方案仅适用于已登记设备，不适用于未登记设备。',answer:'方案仅适用于已登记设备，不适用于未登记设备。'},
  {question:'是否包括驻场服务？',fact:'服务不包括驻场。',answer:'服务不包括驻场。'},
  {question:'有什么产品？',fact:'产品有合成甲与合成乙，可按清单配套。',answer:'产品有合成甲与合成乙，可按清单配套。'}
];
function prepare(f){return fast.prepareFastSalesContract({communication:f.question,facts:[],intent:'general',nextAction:'说明已确认事实',replies:Object.fromEntries(modes.map(m=>[m,f.answer])),approvedFacts:[{sourceId:'synthetic-source',excerpt:f.fact}]});}

test('post-processing preserves supported alternatives, conjunctions, conditions, negation and direct answers in all levels',async()=>{
  for(const fixture of fixtures){const prepared=prepare(fixture);let captured,calls=0;
    const result=await fast.runFastSalesRuntime({prepared,businessPackId:'isolated',customerId:'',provider:{providerName:'offline',modelId:'no-network',capabilities:()=>({structuredOutput:true}),invokeStructured:async request=>{captured=request;calls++;return {status:'success',usage:{},output:{customer_reply:prepared.replyDrafts,customer_judgment:request.input.approved_customer_judgment,next_action:{action:request.input.approved_next_action},citations:['synthetic-source'],recommended_assets:[]}};}}});
    assert.equal(result.status,'success',fixture.question);assert.equal(calls,1);assert.equal(result.retryCount,0);
    assert.deepEqual(captured.input.approved_facts,prepared.approvedFacts);assert.equal(captured.input.primary_question,fixture.question);assert.equal(captured.input.safe_reply_drafts,undefined);
    const visible=formatting.sanitizeAdvisorVisibleOutput({summary:fixture.question,replies:result.customerReply,recommendedAction:result.nextAction});
    for(const mode of modes){assert.equal(result.customerReply[mode],fixture.answer);assert.equal(visible.replies[mode],fixture.answer);assert.doesNotMatch(visible.replies[mode],/[?？]/);}
  }
});

test('actual provider request carries one shared fact-fidelity instruction without altering source content',async()=>{
  const prepared=prepare(fixtures[0]);let captured;
  await fast.runFastSalesRuntime({prepared,businessPackId:'isolated',customerId:'',provider:{providerName:'offline',modelId:'no-network',capabilities:()=>({structuredOutput:true}),invokeStructured:async request=>{captured=request;return {status:'unavailable',usage:{},safeErrorCode:'OFFLINE_NO_MODEL'};}}});
  const contract=captured.systemContract.join('\n');
  for(const topic of ['事实断言','配置','标准','承诺','选择','并列','条件','否定','三档','直接回答'])assert.ok(contract.includes(topic),topic);
  assert.deepEqual(captured.input.approved_facts,[{sourceId:'synthetic-source',excerpt:fixtures[0].fact}]);
  assert.equal(captured.input.customer_history,'');assert.deepEqual(captured.input.approved_materials,[]);
  assert.doesNotMatch(contract,/原配精材|第0(?:01|21)题|二次烘干碳化|除标准配置外/);
});

test('diagnosis: existing formatter does not introduce configuration assertions or merge alternatives',()=>{
  // Generic analogues of the observed drift: unsupported model text is not
  // repaired by formatting. Only real-model acceptance can validate the prompt.
  for(const text of ['产品除预设套餐外，也可以按清单配套。','服务包含检修校准。']){
    assert.equal(formatting.formatHumanSendDraft(text),text);
    const visible=formatting.sanitizeAdvisorVisibleOutput({summary:'介绍服务',replies:Object.fromEntries(modes.map(m=>[m,text])),recommendedAction:'说明服务'});
    for(const mode of modes)assert.equal(visible.replies[mode],text);
  }
});
