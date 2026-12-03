// Real application services; isolated storage and provider transport, no real chats.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { loadTypescriptModule } = require('./typescript-module-loader');
const { createCheckpointStore, matches: match } = require('./wecom-checkpoint-fixture');
const root = path.resolve(__dirname, '..');

test('effective revision scopes start/result to tenant, customer and original task; unavailable providers fail before analysis', async (t) => {
  const checkpoints = createCheckpointStore();
  const originalPilot = process.env.WECOM_DATAZONE_PILOT_JSON;
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 10, 28) });
  t.after(() => {
    checkpoints.reset();
    if (originalPilot === undefined) delete process.env.WECOM_DATAZONE_PILOT_JSON;
    else process.env.WECOM_DATAZONE_PILOT_JSON = originalPilot;
  });
  const hash = text => crypto.createHash('sha256').update(text).digest('hex');
  const provider = { WecomProviderError: class extends Error {}, getVerifiedExternalContact: async () => ({}),
    getCorpAccessToken: async () => { throw new Error('Unexpected upload'); } };
  const actualClient = loadTypescriptModule(path.join(root, 'lib/wecom/datazone-client.ts'), {
    '@/lib/wecom/provider-client': provider
  });
  const sources = ['A', 'B'].map(enterpriseId => ({ enterpriseId, id: 'source-' + enterpriseId,
    name: 'approved knowledge', type: 'text', category: 'other', normalizedText: 'Isolated approved content',
    contentHash: hash('Isolated approved content'), updatedAt: new Date('2026-10-14T00:00:00Z'), lifecycle: 'imported' }));
  sources.push({ ...sources[0], id: 'champion-excluded', category: 'champion_playbook', type: 'champion_playbook' });
  let permission = true, oldProgram = false, notifications = true, mutateResult = false, messageId = 'same-message', messageTime = 1;
  const jobs = [], calls = [], events = [], rawErrors = [];
  const addNotification = enterpriseId => events.push({ id: enterpriseId + '-event-' + events.length,
    enterpriseId, suiteId: 'suite', corpId: enterpriseId, receivedAt: new Date(), status: 'pending', notifyIdCiphertext: 'isolated' });
  const prisma = {
    wecomReadCheckpoint: checkpoints.model,
    knowledgeSource: { findMany: async ({ where, orderBy }) => {
      assert.deepEqual(orderBy, { id: 'asc' });
      assert.deepEqual(where.category, { not: 'champion_playbook' });
      assert.deepEqual(where.type, { not: 'champion_playbook' });
      return structuredClone(sources.filter(row => match(row, where)));
    } },
    wecomEmployeeBinding: { findMany: async ({ where }) => {
      assert.equal(where.suiteId, 'suite'); assert.equal(where.userId, 'member');
      assert.deepEqual(where.authorization, { authorizationStatus: 'active', cancelledAt: null, agentId: 'agent', enterprise: { enterpriseStatus: 'active' } });
      return ['A', 'B'].includes(where.enterpriseId) ? [{ suiteId: 'suite', corpId: where.enterpriseId, wecomUserId: where.userId }] : [];
    } },
    customer: { findFirst: async ({ where }) => where.businessPack.enabled && ['A', 'B'].includes(where.enterpriseId)
      && where.id === where.enterpriseId + ':' + where.wecomExternalUserId ? { id: where.id } : null },
    wecomSmartReplyResult: {
      findFirst: async ({ where }) => structuredClone(jobs.filter(row => match(row, where))
        .sort((a, b) => b.messageSentAt - a.messageSentAt || b.createdAt - a.createdAt)[0] || null),
      upsert: async ({ where, create, update }) => {
        let row = jobs.find(row => match(row, where.enterpriseId_customerId_conversationScope_messageId));
        if (row) Object.assign(row, update);
        else {
          if (jobs.some(row => ['enterpriseId', 'customerId', 'messageId'].every(key => row[key] === create[key]))) {
            throw Object.assign(new Error('Duplicate scoped message'), { code: 'P2002' });
          }
          row = { id: 'result-' + jobs.length, createdAt: new Date(), ...structuredClone(create) }; jobs.push(row);
        }
        return structuredClone(row);
      },
      updateMany: async ({ where, data }) => { const rows = jobs.filter(row => match(row, where)); rows.forEach(row => Object.assign(row, structuredClone(data))); return { count: rows.length }; }
    },
    wecomDataZoneNotification: {
      findFirst: async ({ where }) => notifications ? structuredClone(events.filter(row => checkpoints.matchesNotification(row, where))
        .sort((a, b) => a.receivedAt - b.receivedAt || a.id.localeCompare(b.id))[0] || null) : null,
      updateMany: async ({ where, data }) => { const rows = events.filter(row => match(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length }; }
    }
  };
  const client = {
    DATAZONE_REPLY_CONTRACT: 'three-strategy-v4', DataZoneError: actualClient.DataZoneError,
    DATAZONE_ABILITIES: { knowledge: 'knowledge', prepare: 'prepare', start: 'start', result: 'result' },
    opaqueHash: hash, safeDataZoneError: error => {
      // Capture before service wrapping: an unexpected TypeError/assertion must retain its original stack.
      const raw = { name: error.name, code: error.code || null, message: error.message, stack: error.stack };
      rawErrors.push(raw); console.error('[fifth-regression:raw-error]', JSON.stringify(raw));
      return actualClient.safeDataZoneError(error);
    },
    assertDataZoneAvailable: async () => { if (!permission) throw new actualClient.DataZoneError('BLOCKED_DATAZONE_PERMISSION'); },
    dataZoneConfiguration: () => ({ programId: 'isolated-program', modelAbilityId: 'isolated-model' }),
    decryptDataZoneSecretKey: () => 'isolated-key', parsePreparedMessages: value => value,
    parseAnalysis: value => ({ status: 'ready', analysis: value.analysis }),
    callDataZoneProgram: async (corp, ability, input) => {
      calls.push({ corp, ability, input: structuredClone(input) });
      if (ability === 'start' || ability === 'result') assert.equal(input.contract_version, 'three-strategy-v4');
      if (ability === 'start') {
        assert.deepEqual(input.source_documents.map(row => row.source_id), ['source-' + corp]);
        const task = jobs.find(row => row.id === input.operation_id);
        assert.ok(task); assert.equal(task.enterpriseId, corp);
        assert.equal(task.customerId, corp + ':' + input.external_userid);
        assert.equal(JSON.parse(task.analysisJson).knowledge_revision, input.knowledge_revision);
      }
      if (ability === 'knowledge') {
        if (oldProgram) throw new actualClient.DataZoneError('DATAZONE_PROGRAM_FAILED');
        return { status: input.empty ? 'KNOWLEDGE_EMPTY' : 'KNOWLEDGE_READY', knowledge_revision: input.knowledge_revision, kb_id: 'kb-' + corp };
      }
      if (ability === 'prepare') return [{ msgid: messageId, send_time: messageTime }];
      if (ability === 'start') return { status: 'ANALYSIS_STARTED', jobid: 'provider-' + input.operation_id };
      if (ability === 'result') {
        const task = jobs.find(row => row.jobId === input.jobid);
        assert.ok(task); assert.equal(task.enterpriseId, corp);
        assert.equal(task.customerId, corp + ':' + input.external_userid);
        assert.equal(JSON.parse(task.analysisJson).knowledge_revision, input.knowledge_revision);
        if (mutateResult) sources.find(row => row.enterpriseId === corp).updatedAt = new Date('2026-10-14T00:00:02Z');
        const source = sources.find(row => row.enterpriseId === corp);
        return { analysis: { reply_options: ['稳妥回应', '价值沟通', '推进下一步'].map((level, i) => ({
          level, status: 'ready', text: ['I understand the current concern and will first clarify the intended use.', 'The approved material explains the available approach for this use.', 'Could we agree on a small sample review as the next step?'][i],
          source_refs: [{ source_id: source.id, content_hash: source.contentHash }]
        })) } };
      }
      throw new Error('Unexpected ability');
    }
  };
  const overrides = {
    '@/lib/prisma': { prisma }, '@/lib/wecom/datazone-client': client,
    '@/lib/knowledge/knowledge-mvp': { knowledgeMvpEnabled: () => true },
    '@/lib/wecom/provider-client': provider,
    '@/lib/wecom/configuration': { configuredSuiteId: () => 'suite' },
    '@/lib/wecom/secret-store': { decryptWecomCredential: () => 'isolated' }
  };
  const knowledge = loadTypescriptModule(path.join(root, 'lib/wecom/datazone-knowledge.ts'), overrides);
  overrides['@/lib/wecom/datazone-knowledge'] = knowledge;
  const service = loadTypescriptModule(path.join(root, 'lib/sales/current-conversation-reply.ts'), overrides);
  const leases = loadTypescriptModule(path.join(root, 'lib/wecom/read-checkpoint.ts'), overrides);

  // Exercise the real checkpoint functions: CAS winner, expiration, fencing, scope and unique key.
  const leaseScope = { id: leases.readCheckpointId('result', 'A', 'lease-contract-task'), enterpriseId: 'A', corpId: 'A', conversationScope: 'lease-contract' };
  const contenders = await Promise.all([leases.acquireReadCheckpoint(leaseScope), leases.acquireReadCheckpoint(leaseScope)]);
  assert.equal(contenders.filter(Boolean).length, 1);
  const oldLease = contenders.find(Boolean);
  assert.equal(await leases.assertReadLease(oldLease.id, oldLease.leaseToken), true);
  const detached = await checkpoints.model.findUnique({ where: { id: oldLease.id } });
  detached.payloadJson = 'not persisted';
  assert.equal((await checkpoints.model.findUnique({ where: { id: oldLease.id } })).payloadJson, '{}');
  t.mock.timers.tick(5 * 60_000 + 1);
  assert.equal(await leases.assertReadLease(oldLease.id, oldLease.leaseToken), false);
  assert.equal(await leases.acquireReadCheckpoint({ ...leaseScope, enterpriseId: 'B' }), null);
  const newLease = await leases.acquireReadCheckpoint(leaseScope);
  assert.ok(newLease); assert.notEqual(newLease.leaseToken, oldLease.leaseToken);
  assert.equal((await leases.finishReadCheckpoint(oldLease.id, oldLease.leaseToken, { status: 'done', revision: 'old' })).count, 0);
  assert.equal((await checkpoints.model.updateMany({ where: { id: oldLease.id, updatedAt: new Date(0) }, data: { revision: 'stale-cas' } })).count, 0);
  assert.equal((await leases.finishReadCheckpoint(newLease.id, newLease.leaseToken, { status: 'ready', revision: 'new' })).count, 1);
  assert.equal((await checkpoints.model.findUnique({ where: { id: newLease.id } })).revision, 'new');
  assert.equal(await leases.acquireReadCheckpoint(leaseScope), null, 'not due yet');
  const otherTask = { ...leaseScope, id: leases.readCheckpointId('result', 'A', 'another-task') };
  assert.ok(await leases.acquireReadCheckpoint(otherTask));
  await assert.rejects(checkpoints.model.upsert({ where: { id: 'absent' }, create: leaseScope, update: {} }), { code: 'P2002' });
  checkpoints.reset();
  assert.equal(checkpoints.snapshot().length, 0);

  const invoke = (tenant, customer = 'one') => {
    process.env.WECOM_DATAZONE_PILOT_JSON = JSON.stringify({ enterpriseId: tenant, userId: 'member', suiteId: 'suite', corpId: tenant, agentId: 'agent', wecomUserId: 'member' });
    return service.currentConversationReply({ enterpriseId: tenant, userId: 'member', role: 'sales' }, { customerId: tenant + ':' + customer, externalUserId: customer });
  };
  addNotification('A'); addNotification('B');
  const revisionA = (await knowledge.effectiveKnowledge('A')).revision;
  const revisionB = (await knowledge.effectiveKnowledge('B')).revision;
  assert.match(revisionA, /^[a-f0-9]{64}$/); assert.notEqual(revisionA, revisionB);
  assert.equal((await invoke('A')).status, 'ANALYZING');
  const ready = await invoke('A'); assert.equal(ready.status, 'READY');
  assert.deepEqual(Object.values(ready.optionStatus), ['ready', 'ready', 'ready']);
  const start = calls.find(call => call.ability === 'start');
  const result = calls.find(call => call.ability === 'result');
  assert.equal(start.input.knowledge_revision, revisionA); assert.equal(start.input.knowledge_base_id, 'kb-A');
  assert.equal(result.input.knowledge_revision, revisionA); assert.equal(result.input.jobid, jobs[0].jobId);
  assert.equal(JSON.parse(jobs[0].analysisJson).knowledge_revision, revisionA);
  assert.equal(ready.smartReplyId, jobs[0].id);
  await invoke('A'); assert.equal(calls.filter(call => call.ability === 'start').length, 1);
  await invoke('B'); await invoke('A', 'two');
  assert.equal(new Set(jobs.map(job => job.conversationScope)).size, 3);
  assert.equal(calls.find(call => call.ability === 'start' && call.corp === 'B').input.knowledge_revision, revisionB);
  assert.equal(calls.filter(call => call.ability === 'knowledge' && call.corp === 'A').length, 1);

  // Permission checks occur on NEW receipts, not repeated reads of an already verified receipt.
  addNotification('A');
  let count = calls.length; permission = false;
  await assert.rejects(invoke('A'), { code: 'BLOCKED_DATAZONE_PERMISSION', status: 403 }); assert.equal(calls.length, count);
  // Expire the existing knowledge cache and receipt retry time without changing revision/expectations.
  t.mock.timers.tick(5 * 60_000 + 1);
  permission = true; oldProgram = true; count = jobs.length;
  await assert.rejects(invoke('A'), { code: 'DATAZONE_PROGRAM_FAILED' }); assert.equal(jobs.length, count);
  oldProgram = false; sources[0].updatedAt = new Date('2026-10-14T00:00:01Z');
  count = calls.filter(call => call.ability === 'start').length;
  await assert.rejects(invoke('A', 'two'), { code: 'DATAZONE_KNOWLEDGE_REVISION_CHANGED' });
  assert.equal(calls.filter(call => call.ability === 'start').length, count);
  assert.equal(jobs.find(job => job.customerId === 'A:two').status, 'failed');
  notifications = false;
  await assert.rejects(invoke('A'), { code: 'DATAZONE_KNOWLEDGE_REVISION_CHANGED' });
  notifications = true; messageId = 'new-message'; messageTime = 2;
  assert.equal((await invoke('A', 'two')).status, 'ANALYZING');
  const originalTask = jobs.find(job => job.customerId === 'A:two' && job.messageId === 'same-message');
  const nextTask = jobs.find(job => job.customerId === 'A:two' && job.messageId === 'new-message');
  assert.notEqual(originalTask.id, nextTask.id);
  assert.equal(originalTask.status, 'failed');
  assert.equal(JSON.parse(originalTask.analysisJson).knowledge_revision, revisionA);
  assert.equal(JSON.parse(nextTask.analysisJson).knowledge_revision, (await knowledge.effectiveKnowledge('A')).revision);
  await invoke('A', 'three'); mutateResult = true;
  await assert.rejects(invoke('A', 'three'), { code: 'DATAZONE_KNOWLEDGE_REVISION_CHANGED' });
  assert.notEqual(jobs.find(job => job.customerId === 'A:three').status, 'ready');
  assert.equal(JSON.parse(nextTask.analysisJson).knowledge_revision, JSON.parse(jobs.find(job => job.customerId === 'A:three').analysisJson).knowledge_revision);
  assert.equal(jobs[0].status, 'ready'); assert.equal(JSON.parse(jobs[0].analysisJson).knowledge_revision, revisionA);

  // Finish B's original task before testing empty knowledge on a NEW message notification.
  mutateResult = false;
  assert.equal((await invoke('B')).status, 'READY');
  addNotification('B');
  sources[1].lifecycle = 'disabled';
  await assert.rejects(invoke('B'), { code: 'DATAZONE_KNOWLEDGE_EMPTY' });
  assert.ok(rawErrors.every(error => ['BLOCKED_DATAZONE_PERMISSION', 'DATAZONE_PROGRAM_FAILED', 'DATAZONE_KNOWLEDGE_REVISION_CHANGED', 'DATAZONE_KNOWLEDGE_EMPTY'].includes(error.code)));
  const knowledgeRows = checkpoints.snapshot().filter(row => row.id === leases.readCheckpointId('knowledge', row.enterpriseId, row.corpId, 'isolated-program'));
  assert.equal(knowledgeRows.length, 2);
  assert.equal(new Set(knowledgeRows.map(row => row.enterpriseId)).size, 2);
});
