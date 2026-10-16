// Replay saved real outputs locally. This is not a new model or browser run.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {loadTypescriptModule}=require('./typescript-module-loader');
const {applySmartReplyStageContext}=loadTypescriptModule(path.resolve('lib/smart-reply.ts'));
const runs=require('../docs/acceptance/2026-10-16-reply-mechanism-real-ark.json').runs;
test('all nine recorded real outputs keep wording when customer stage is unknown',()=>{
  const run=runs[0];assert.equal(run.modelCalls.length,9);
  for(const call of run.modelCalls){const analysis={replies:call.replies,recommendedReply:call.replies.standard,semanticSignals:{genericFallbackTriggered:true}};assert.equal(applySmartReplyStageContext(analysis,''),analysis);assert.deepEqual(analysis.replies,call.replies);}
});
test('confirmed-stage bridge and existing concrete clarification remain unchanged',()=>{
  const analysis={replies:{short:'先核对。',standard:'先核对。',detailed:'先核对相关事项。'},recommendedReply:'先核对。',semanticSignals:{genericFallbackTriggered:true}};
  assert.match(applySmartReplyStageContext(analysis,'new').replies.standard,/如果方便/);
  const clarified={...analysis,replies:{...analysis.replies,standard:'您说的是见面还是看样？'}};
  assert.equal(applySmartReplyStageContext(clarified,'new'),clarified);
});
