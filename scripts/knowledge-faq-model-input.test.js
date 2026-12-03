// Exercise the real advisor entry point with synthetic stores and provider responses.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
function loadBattle(store, provider, runV3Shadow) {
  // Each test must bind its own dependencies when the TypeScript modules are first loaded.
  delete require.cache[require.resolve('./typescript-module-loader')];
  const { loadTypescriptModule } = require('./typescript-module-loader');
  const overrides = {
    '@/lib/prisma': { prisma: store },
    '@/lib/ai/configured-production-llm-provider': { configuredProductionLLMProvider: () => provider }
  };
  if (runV3Shadow) {
    const runtime = loadTypescriptModule(path.resolve(__dirname, '../lib/ai/reasoning-v3-runtime.ts'), overrides);
    overrides['@/lib/ai/reasoning-v3-runtime'] = { ...runtime, runV3Shadow };
  }
  return loadTypescriptModule(path.resolve(__dirname, '../lib/battle-store.ts'), overrides);
}

test('complete FAQ supplies its exact answer instead of missing-definition drafts; no FAQ keeps original guard', async () => {
  const keys = { MARKETCLAW_KNOWLEDGE_V1_ENABLED: 'true', MARKETCLAW_REASONING_ARCHITECTURE: 'v3', MARKETCLAW_V3_CANDIDATE_VALIDATED: 'true', MARKETCLAW_SALES_RESPONSE_MODE: 'fast' };
  const previous = Object.fromEntries(Object.keys(keys).map(k => [k, process.env[k]]));
  Object.assign(process.env, keys);
  let request;
  let rows = [{ id: 'synthetic-faq', name: '合成契约测试', type: 'text', contentHash: 'test', normalizedText: '024. 精配料是什么？\n这是合成测试答案，仅验证原文传递，不作为企业知识。' }];
  const pack = 'yuanpei-manual-acceptance-pack';
  const customer = { id: 'synthetic-customer', enterpriseId: 'synthetic-tenant', businessPackId: pack, name: '测试', contact: '测试', stage: 'new', coreNeed: '', obstacle: '', stakeholderRead: '', lastCommunication: '', risk: '', opportunity: '', nextAction: '' };
  const store = {
    businessPack: { findMany: async () => [{ id: pack, enabled: true }] },
    customer: { findFirst: async () => customer },
    stageOption: { findMany: async ({ where }) => { assert.equal(where.enterpriseId, customer.enterpriseId); return []; } },
    battleRecord: { findMany: async ({ where }) => {
      assert.equal(where.customerId, customer.id);
      assert.equal(where.customer.enterpriseId, customer.enterpriseId);
      return [];
    } },
    arsenalItem: { findMany: async () => [] },
    replyPhrase: { findMany: async () => [] },
    knowledgeSource: { findMany: async () => rows }
  };
  const provider = { providerName: 'request-interceptor', modelId: 'no-model-call', capabilities: () => ({ structuredOutput: true }), invokeStructured: async input => { request = input; return { status: 'unavailable', usage: { latencyMs: 0 }, safeErrorCode: 'TEST_NO_MODEL_CALL' }; } };
  try {
    const battle = loadBattle(store, provider);
    const input = { enterpriseId: customer.enterpriseId, customerId: customer.id, businessPackId: pack, communication: '精配料是什么？' };
    await assert.rejects(battle.analyzeCustomer(input));
    assert.equal(request.input.safe_reply_drafts, undefined);
    assert.equal(request.input.approved_facts[0].excerpt, rows[0].normalizedText);
    assert.doesNotMatch(request.input.approved_next_action, /正式定义.*核实|没有.*定义/);
    rows = [];
    await assert.rejects(battle.analyzeCustomer(input));
    assert.match(request.input.safe_reply_drafts.standard, /核实|正式资料/);
    assert.deepEqual(request.input.approved_facts, []);
  } finally {
    for (const key of Object.keys(keys)) if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
  }
});

test('V2 and deep V3 keep template citations separate from unused search results', async () => {
  const keys = { MARKETCLAW_KNOWLEDGE_V1_ENABLED: 'true', MARKETCLAW_REASONING_ARCHITECTURE: 'v2',
    MARKETCLAW_V3_CANDIDATE_VALIDATED: 'true', MARKETCLAW_SALES_RESPONSE_MODE: 'deep' };
  const previous = Object.fromEntries(Object.keys(keys).map(k => [k, process.env[k]]));
  Object.assign(process.env, keys);
  let rows = [];
  let customer;
  const source = (id, name, text) => ({ id, name, type: 'text', contentHash: id, normalizedText: `${name}\n${text}` });
  const store = {
    businessPack: { findMany: async ({ where }) => { assert.equal(where.enterpriseId, customer.enterpriseId); return [{ id: customer.businessPackId, enabled: true }]; } },
    customer: { findFirst: async ({ where }) => { assert.equal(where.enterpriseId, customer.enterpriseId); return customer; } },
    stageOption: { findMany: async () => [] },
    battleRecord: { findMany: async () => [] },
    arsenalItem: { findMany: async () => [] },
    replyPhrase: { findMany: async () => [] },
    knowledgeSource: { findMany: async ({ where }) => { assert.equal(where.enterpriseId, customer.enterpriseId); return rows; } }
  };
  const provider = { providerName: 'must-not-call', modelId: 'none', capabilities: () => ({ structuredOutput: true }), invokeStructured: async () => { throw new Error('V2 rule path must not call a model'); } };
  try {
    const shadowSummary = '已在本地验证的合成判断';
    const battle = loadBattle(store, provider, async () => ({
      status: 'success',
      interpretation: { understandingSummary: shadowSummary, businessMeaning: '合成业务判断' },
      validation: { validatedReasoning: { noActionReason: '需核对情况', businessImplication: '合成业务判断' } },
      responseGuard: { passed: true, visibleText: '合成的模型回答，不能替换销售草稿。' },
      arsenal: { materialIds: [], reasons: {} }
    }));
    const { loadTypescriptModule } = require('./typescript-module-loader');
    const knowledge = loadTypescriptModule(path.resolve(__dirname, '../lib/knowledge/knowledge-mvp.ts'));
    const run = async (pack, communication, nextRows) => {
      customer = { id: `customer-${pack}`, enterpriseId: 'synthetic-tenant', businessPackId: pack, name: '测试', contact: '测试', stage: 'new', coreNeed: '', obstacle: '', stakeholderRead: '', lastCommunication: '', risk: '', opportunity: '', nextAction: '' };
      rows = nextRows;
      const analysis = await battle.analyzeCustomer({ enterpriseId: customer.enterpriseId, customerId: customer.id, businessPackId: pack, communication });
      return { analysis, raw: knowledge.rankKnowledgeSources(rows, communication), visible: (analysis.knowledgeCitations ?? []).map(item => item.sourceId) };
    };

    // Negative: generic_sales rule replies only ask for verification and use no retrieved conclusion.
    const question = '你们原木板材为什么稳定？';
    const generic = 'synthetic-generic-pack';
    const none = await run(generic, question, []);
    const incidental = await run(generic, question, [source('incidental', '发货安排', '本批原木板材的发货时间稳定，预计每周三统一发出。')]);
    const denial = source('denial', '材料登记', '原木板材是本批次的材料名称。资料没有记载尺寸稳定的原因。');
    const denied = await run(generic, question, [denial]);
    const causal = await run(generic, question, [source('causal', '干燥调湿工序', '本组原木板材先分段干燥，再静置调湿。板材内部的含水率差减小，所以在同一环境下尺寸较稳定。')]);
    assert.deepEqual(incidental.raw.map(item => item.sourceId), ['incidental']);
    assert.deepEqual(denied.raw.map(item => item.sourceId), ['denial']);
    assert.equal(causal.raw.length, 1, 'fixture must retrieve a relevant candidate');
    for (const item of [none, incidental, denied, causal]) {
      assert.deepEqual(item.visible, []);
      assert.equal(item.analysis.approvedSourceGap, true);
      assert.deepEqual(item.analysis.replies, none.analysis.replies);
      assert.doesNotMatch(JSON.stringify(item.analysis.replies), /每周三|分段干燥|静置调湿|含水率差/);
    }

    // Positive: pilot-pack process replies keep exactly the source that gated them, not other candidates.
    const pilot = 'yuanpei-manual-acceptance-pack';
    const drying = source('drying', '二次烘干工艺说明', '二次烘干是在原有干燥基础上再次调整木料含水状态，用于提高材料稳定性。');
    const general = source('general-drying', '烘干说明', '烘干有什么用：普通烘干用于降低木料初始含水。');
    const purpose = await run(pilot, '二次烘干有什么用？', [general, drying]);
    assert.deepEqual(purpose.raw.map(item => item.sourceId).sort(), ['drying', 'general-drying']);
    assert.deepEqual(purpose.visible, ['drying']);
    assert.equal(purpose.analysis.approvedSourceGap, false);
    assert.match(purpose.analysis.replies.standard, /二次烘干是在原有干燥基础上/);
    const parameter = await run(pilot, '二次烘干温度多少度？', [general, drying]);
    assert.deepEqual(parameter.visible, ['drying']);
    assert.equal(parameter.analysis.approvedSourceGap, false);
    assert.match(parameter.analysis.replies.standard, /没有可以直接套用到所有产品的温度和时长/);
    for (const [id, term, evidence, expectedReply] of [
      ['moisture', '含水率', '所有产品统一执行含水率≤12%。', /所有产品统一执行含水率≤12%/],
      ['pressing', '无水压贴', '无水压贴通过受控压贴减少额外水分影响。', /无水压贴是正式名称/]
    ]) {
      const matched = await run(pilot, `${term}是什么？`, [source(id, term, evidence)]);
      assert.deepEqual(matched.visible, [id]);
      assert.equal(matched.analysis.approvedSourceGap, false);
      assert.match(matched.analysis.replies.standard, expectedReply);
    }

    // The selected V3 interpretation is visible, but its model response is not the displayed draft.
    process.env.MARKETCLAW_REASONING_ARCHITECTURE = 'v3';
    for (const [pack, query, sources, v2] of [[generic, question, [denial], denied],
      [pilot, '二次烘干有什么用？', [general, drying], purpose]]) {
      const v3 = await run(pack, query, sources);
      assert.notEqual(v2.analysis.summary, shadowSummary);
      assert.equal(v3.analysis.summary, shadowSummary);
      assert.deepEqual(v3.analysis.replies, v2.analysis.replies);
      assert.deepEqual(v3.visible, v2.visible);
      assert.equal(v3.analysis.approvedSourceGap, v2.analysis.approvedSourceGap);
    }
  } finally {
    for (const key of Object.keys(keys)) if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
  }
});
