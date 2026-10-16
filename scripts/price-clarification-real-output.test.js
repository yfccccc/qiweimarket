// Replay captured real Ark output; this is not a new model call or browser test.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {loadTypescriptModule}=require('./typescript-module-loader');
const fast=loadTypescriptModule(path.resolve('lib/ai/fast-sales-runtime.ts'),{'@/lib/prisma':{prisma:{}}});
const evidence=require('../docs/acceptance/2026-10-15-sales-fact-clarity-real-ark.json');
const run=evidence.runs.find(r=>r.guardFailure==='FAST_RESPONSE_GUARD_SHORT_REPLY');
const replies=run.modelCalls[0].replies;
const prepared=fast.prepareFastSalesContract({facts:[],communication:run.results[0].question,intent:'general',nextAction:'核实报价范围和付款条件',replies});
const context={businessPackId:'isolated',customerId:''};
test('captured real tax/payment clarification passes all three reply levels',()=>{
 for(const mode of ['short','standard','detailed']) assert.ok(fast.safeReply(replies[mode],mode,prepared,context));
});
test('tax/payment synonym does not accept an unrelated opening',()=>{
 assert.equal(fast.safeReply('您好，很高兴为您服务。请发报价。','short',prepared,context),null);
});
const store=loadTypescriptModule(path.resolve('lib/battle-store.ts'),{'@/lib/prisma':{prisma:{}}});
const template=loadTypescriptModule(path.resolve('lib/business-pack/whole-wood-v1.ts')).WHOLE_WOOD_BUSINESS_PACK_V1;
const materials=template.weapons.map((w,i)=>({id:String(i),title:w.name,category:w.category,description:w.material,script:w.talkTrack,audience:w.audience,useScenario:w.useScenario}));
test('tax/payment question does not become a price objection or trial recommendation',()=>{
 const signals=store.analyzeSalesSignals(run.results[0].question).signals;
 assert.equal(signals.priceObjection,false);
 assert.deepEqual(store.rankArsenalForSignals(materials,signals),[]);
 assert.equal(store.analyzeSalesSignals('这个含税价格太贵了').signals.priceObjection,true);
});
test('existing audience/scenario metadata prioritizes quality evidence over generic product introduction',()=>{
 const signals=store.analyzeSalesSignals('客户担心材料色差和开裂，有品质保障资料吗？').signals;
 const ids=store.rankArsenalForSignals(materials,signals);
 assert.equal(materials.find(m=>m.id===ids[0]).title,'《品质稳定性证据包》');
});
