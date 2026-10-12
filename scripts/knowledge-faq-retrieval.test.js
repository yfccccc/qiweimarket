const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTypescriptModule } = require('./typescript-module-loader');
const { rankKnowledgeSources, retrieveKnowledgeSources } = loadTypescriptModule(path.resolve(__dirname, '../lib/knowledge/knowledge-mvp.ts'));
const row = normalizedText => ({ id: 'test-source', name: '测试FAQ', type: 'text', contentHash: 'test-hash', normalizedText });

test('FAQ retrieval keeps the complete multiline answer beyond 280 characters and excludes the next question', () => {
  const answer = '这是对应的正式解释。'.repeat(40) + '\n最后的适用条件不可遗漏。';
  const result = rankKnowledgeSources([row(`024. 测试材料是什么？\n${answer}\n025. 下个产品是什么？\n不属于本题的答案。`)], '测试材料是什么？')[0];
  assert.equal(result.excerpt, `024. 测试材料是什么？\n${answer}`);
  assert.match(result.location, /第024题/);
  assert.equal(result.contentHash, 'test-hash');
});

test('an empty FAQ question cannot borrow the next answer', () => {
  assert.deepEqual(rankKnowledgeSources([row('024. 独有问题是什么？\n025. 其他事情是什么？\n其他答案。')], '独有问题'), []);
});

test('FAQ stops at a section heading and supports Markdown numbered questions', () => {
  const result = rankKnowledgeSources([row('## 024. 特殊木料是什么？\n对应答案。\n第四部分 其他事项\n不相关内容。')], '特殊木料')[0];
  assert.equal(result.excerpt, '## 024. 特殊木料是什么？\n对应答案。');
});

test('ordinary knowledge keeps existing paragraph and excerpt boundaries', () => {
  const result = rankKnowledgeSources([row('标题\n木料内容。'.repeat(80))], '木料内容')[0];
  assert.equal(result.excerpt, '木料内容。标题');
  assert.equal(result.location, '第2段');
});

test('existing tenant, imported lifecycle and disabled retrieval boundaries remain intact', async () => {
  const previous = process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED;
  try {
    process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED = 'true';
    const store = { knowledgeSource: { findMany: async args => {
      assert.deepEqual(args.where, { enterpriseId: 'test-tenant', lifecycle: 'imported' });
      assert.equal(args.take, 100);
      return [row('001. 木料是什么？\n对应的解释。')];
    } } };
    assert.equal((await retrieveKnowledgeSources(store, 'test-tenant', '木料是什么？')).length, 1);
    process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED = 'false';
    assert.deepEqual(await retrieveKnowledgeSources({ knowledgeSource: { findMany: () => { throw Error('must not read'); } } }, 'test-tenant', '木料'), []);
  } finally {
    if (previous === undefined) delete process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED;
    else process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED = previous;
  }
});
