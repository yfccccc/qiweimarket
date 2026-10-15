// Isolated synthetic regression cases. Never imported into enterprise knowledge.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTypescriptModule } = require('./typescript-module-loader');
const overrides = { '@/lib/prisma': { prisma: {} } };
const store = loadTypescriptModule(path.resolve('lib/battle-store.ts'), overrides);
const fast = loadTypescriptModule(path.resolve('lib/ai/fast-sales-runtime.ts'), overrides);
const smart = loadTypescriptModule(path.resolve('lib/smart-reply.ts'), overrides);
const customer = { id: 'isolated-customer', name: '', contact: '', stage: 'new', coreNeed: '', obstacle: '', stakeholderRead: '', lastCommunication: '', risk: '', opportunity: '', nextAction: '' };
function analyze(message) { return store.analyzeCommunication(customer, message, [], [], undefined, 'sales'); }

for (const question of ['我有个急单，三天可以见过吗？', '急单两天能碰一下吗？', '我这边比较急，明天行不行？']) {
  test(`unclear urgent action is clarified: ${question}`, () => {
    const result = analyze(question);
    assert.equal(result.semanticSignals.deliveryIntent, false);
    assert.equal(result.understanding.needDecision, 'CLARIFY');
    assert.equal(result.understanding.explicitContentSummary.replace(/；/g, '').replace(/吗$/, '吗'), question.replace(/[，。？！?]/g, ''));
    for (const reply of Object.values(result.replies)) {
      assert.match(reply, /[？?]/);
      assert.doesNotMatch(reply, /三天能不能交|库存|生产排期|物流时间|三天交货/);
    }
    assert.match(result.recommendedAction, /先确认.*具体事项/);
    assert.doesNotMatch(smart.smartReplyIntentLabel(result), /紧急交付/);
    assert.equal(smart.applySmartReplyStageContext(result, 'new').replies.standard, result.replies.standard);
  });
}

test('explicit delivery question still receives delivery conditions, never a promise', () => {
  const result = analyze('我有个急单，三天能交货吗？');
  assert.equal(result.semanticSignals.deliveryIntent, true);
  assert.match(result.replies.standard, /不能直接承诺/);
  assert.match(result.recommendedAction, /规格.*数量.*库存/);
});

test('clarifying opening passes existing reply guard without relaxing facts or promises', () => {
  const question = '我有个急单，三天可以见过吗？';
  const result = analyze(question);
  const prepared = fast.prepareFastSalesContract({ facts: [], communication: question, intent: result.primaryIntent, nextAction: result.recommendedAction, replies: result.replies, unconfirmedDelivery: true });
  const context = { businessPackId: 'isolated-pack', customerId: customer.id };
  assert.ok(fast.safeReply('您说的三天，是想见面沟通吗？我先确认具体事项，再核实时间。', 'standard', prepared, context));
  assert.equal(fast.safeReply('保证三天交付。', 'standard', prepared, context), null);
  assert.equal(fast.safeReply('确认价格是500元。', 'standard', prepared, context), null);
  assert.equal(fast.safeReply('三天交付还不能直接承诺，但可以马上帮您确认。请把数量发我。', 'standard', prepared, context), null);
  assert.ok(fast.safeReply('您指的是三天内见面，还是交货？先确认具体事项，我再核实能否安排。', 'standard', prepared, context));
});
