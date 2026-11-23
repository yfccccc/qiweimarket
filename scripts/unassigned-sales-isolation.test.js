// Actual local analysis/store code, isolated database doubles; no real-model claim.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {loadTypescriptModule}=require('./typescript-module-loader');
let customerReads=0, knowledgeReads=0, allowPack=true;
const prisma={
 businessPack:{findFirst:async({where})=>{assert.deepEqual(where,{enterpriseId:'tenant-a',enabled:true});return allowPack?{id:'pack-a'}:null;},findMany:async({where})=>{assert.equal(where.enterpriseId,'tenant-a');return [{id:'pack-a'}];}},
 customer:{findFirst:async({where})=>{customerReads++;assert.equal(where.enterpriseId,'tenant-a');assert.equal(where.businessPackId,'pack-a');return null;}},
 stageOption:{findMany:async({where})=>{assert.equal(where.enterpriseId,'tenant-a');return [];}},
 knowledgeSource:{findMany:async({where})=>{knowledgeReads++;assert.equal(where.enterpriseId,'tenant-a');return [];}},
 arsenalItem:{findMany:async({where})=>{assert.equal(where.enterpriseId,'tenant-a');assert.equal(where.businessPackId,'pack-a');return [];}},
 replyPhrase:{findMany:async({where})=>{assert.equal(where.enterpriseId,'tenant-a');assert.equal(where.businessPackId,'pack-a');return [];}}
};
const store=loadTypescriptModule(path.resolve('lib/battle-store.ts'),{'@/lib/prisma':{prisma}});
test('unassigned analysis has no customer read/write or history and remains tenant scoped',async()=>{
 process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED='true';
 const result=await store.analyzeCustomer({enterpriseId:'tenant-a',customerId:null,communication:'精配料是什么？',businessPackId:'foreign-pack',confirmedHistory:'已经确认三天交付',providerMode:'rules_only'});
 assert.equal(customerReads,0);assert.ok(knowledgeReads>0);
 assert.equal(result.grounding.customerSource,'unassigned');assert.equal(result.grounding.customerId,'');assert.equal(result.grounding.businessPackId,'pack-a');
 assert.doesNotMatch(JSON.stringify(result),/已经确认三天交付/);
});
test('missing pack never creates a pack or customer',async()=>{
 allowPack=false;
 await assert.rejects(store.analyzeCustomer({enterpriseId:'tenant-a',customerId:null,communication:'问题',providerMode:'rules_only'}),/BusinessPack/);
 allowPack=true;
});
test('explicit unknown/foreign customer is rejected, never silently treated as unassigned',async()=>{
 await assert.rejects(store.analyzeCustomer({enterpriseId:'tenant-a',customerId:'foreign-customer',communication:'问题',businessPackId:'pack-a',providerMode:'rules_only'}),/客户不存在/);
 assert.equal(customerReads,1);
});
test('manual followup requires an actual result before database mutation',()=>{
 const operations=loadTypescriptModule(path.resolve('lib/customer-operations.ts'),{'@/lib/prisma':{prisma}});
 const input={content:'客户原话',summary:'本次摘要',nextAction:'待核实',actionTaken:'',followUpAt:'',currentStageId:''};
 assert.throws(()=>operations.parseManualFollowupInput(input),/本次实际结果/);
 assert.equal(operations.parseManualFollowupInput({...input,result:'已回复，客户待确认'}).result,'已回复，客户待确认');
});
