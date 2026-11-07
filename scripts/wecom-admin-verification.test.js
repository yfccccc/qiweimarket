const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const root = path.resolve(__dirname, '..');
process.env.MARKETCLAW_SESSION_SECRET = randomBytes(48).toString('hex');
process.env.WECOM_SUITE_ID = 'synthetic-suite';
process.env.WECOM_SUITE_SECRET = 'synthetic-secret';
process.env.WECOM_APP_ORIGIN = 'https://verification.invalid';
function load(file, overrides = {}) {
  delete require.cache[require.resolve('./typescript-module-loader')];
  return require('./typescript-module-loader').loadTypescriptModule(path.join(root, file), overrides);
}
const sessions = load('lib/wecom/admin-verification-session.ts');
const target = { enterpriseId: 'tenant-a', enterpriseName: 'Synthetic company', suiteId: 'synthetic-suite',
  corpId: 'corp-a', attemptHash: 'attempt-a', authorizationUpdatedAt: new Date().toISOString(), credentialHash: 'hash-a' };
const cookie = 'synthetic-platform-session';
const providerStub = { getSuiteAccessToken: async () => 'synthetic-suite-token',
  WecomProviderError: class extends Error { constructor(code) { super(code); this.code = code; } } };
const provider = load('lib/wecom/admin-verification-provider.ts', { '@/lib/wecom/provider-client': providerStub });
const grant = { errcode: 0, auth_corp_info: { corpid: 'corp-a', corp_name: 'Synthetic company' },
  auth_info: { agent: [{ agentid: 1000014, auth_mode: 0 }] } };

test('signed short state, session and tenant binding, one callback claim', () => {
  const id = sessions.createAdminVerification(target, cookie);
  assert.match(id, /^[a-f0-9]{96}$/);
  assert.equal(sessions.readAdminVerification(id, cookie, 'tenant-a').phase, 'oauth');
  assert.throws(() => sessions.readAdminVerification(id, cookie, 'tenant-b'));
  assert.throws(() => sessions.readAdminVerification(id, 'other-cookie', 'tenant-a'));
  assert.throws(() => sessions.readAdminVerification(id.slice(0, -1) + (id.endsWith('0') ? '1' : '0'), cookie, 'tenant-a'));
  assert.throws(() => sessions.claimAdminOAuth(id, 'wrong', cookie, 'tenant-a', 'code'));
  sessions.claimAdminOAuth(id, id, cookie, 'tenant-a', 'code-once');
  assert.throws(() => sessions.claimAdminOAuth(id, id, cookie, 'tenant-a', 'code-once'), /REPLAY/);
});
test('code cannot be reused under a different signed state', () => {
  const id = sessions.createAdminVerification(target, cookie);
  assert.throws(() => sessions.claimAdminOAuth(id, id, cookie, 'tenant-a', 'code-once'), /REPLAY/);
});
test('expired and future-clock sessions fail closed', () => {
  const now = Date.now(); const id = sessions.createAdminVerification(target, cookie, now);
  assert.throws(() => sessions.readAdminVerification(id, cookie, 'tenant-a', now + 300000));
  assert.throws(() => sessions.readAdminVerification(id, cookie, 'tenant-a', now - 1));
});
test('identity alone cannot confirm; explicit recovery claim is single use', () => {
  const id = sessions.createAdminVerification(target, cookie);
  const item = sessions.readAdminVerification(id, cookie, 'tenant-a');
  assert.throws(() => sessions.claimAdminRecovery(item));
  Object.assign(item, { phase: 'verified', userId: 'official-user', agentId: '1000014', verifiedAt: Date.now() });
  assert.equal(sessions.claimAdminRecovery(item), true);
  assert.throws(() => sessions.claimAdminRecovery(item));
  item.phase = 'completed'; assert.equal(sessions.claimAdminRecovery(item), false);
});
test('OAuth exact field extraction rejects OpenId and ambiguous identities', () => {
  assert.deepEqual(provider.parseAdminOAuthIdentity({ corpid: 'corp-a', userid: 'user-a' }), { corpId: 'corp-a', userId: 'user-a' });
  for (const value of [{ OpenId: 'user-a' }, { corpid: 'corp-a', open_userid: 'user-a' },
    { corpid: 'corp-a', CorpId: 'corp-b', userid: 'user-a' }, { corpid: 'corp-a', userid: 'user-a', UserId: 'user-b' },
    { corpid: 'corp-a', userid: ' user-a' }, { corpid: 'corp-a', userid: 'user-a', openid: 'other' }]) {
    assert.throws(() => provider.parseAdminOAuthIdentity(value));
  }
});
test('administrator match requires unique userid and numeric auth_type one', () => {
  provider.assertApplicationAdministrator({ admin: [{ userid: 'user-a', auth_type: 1 }] }, 'user-a');
  for (const admin of [[{ userid: 'user-a', auth_type: 0 }], [{ userid: 'user-a', auth_type: '1' }],
    [{ userid: 'user-b', open_userid: 'user-a', auth_type: 1 }], [],
    [{ userid: 'user-a', auth_type: 1 }, { userid: 'user-a', auth_type: 1 }]]) {
    assert.throws(() => provider.assertApplicationAdministrator({ admin }, 'user-a'));
  }
});
test('all agents checked; never infer by array order or accept wrong grant', () => {
  assert.equal(provider.parseInstalledAuthorization(grant, 'corp-a').agentId, '1000014');
  assert.throws(() => provider.parseInstalledAuthorization(grant, 'corp-b'));
  assert.throws(() => provider.parseInstalledAuthorization(grant, 'corp-a', '1000002'));
  const multiple = { ...grant, auth_info: { agent: [{ agentid: 8, auth_mode: 0 }, { agentid: 1000014, auth_mode: 0 }] } };
  assert.throws(() => provider.parseInstalledAuthorization(multiple, 'corp-a'));
  assert.equal(provider.parseInstalledAuthorization(multiple, 'corp-a', '1000014').agentId, '1000014');
  for (const agent of [[], [{ agentid: 1, auth_mode: 1 }], [{ agentid: 1 }], [{ agentid: 1, auth_mode: 0 }, { agentid: 1, auth_mode: 0 }]]) {
    assert.throws(() => provider.parseInstalledAuthorization({ ...grant, auth_info: { agent } }, 'corp-a'));
  }
});
test('official read-only call sequence; no authorization exchange or writes', async () => {
  const calls = [];
  const fetcher = async (value, init) => {
    const url = new URL(value); calls.push(url.pathname);
    assert.equal(url.origin, 'https://qyapi.weixin.qq.com');
    assert.equal(url.searchParams.get('suite_access_token'), 'synthetic-suite-token');
    assert.ok(init.signal); assert.equal(init.cache, 'no-store');
    if (url.pathname.endsWith('getuserinfo3rd')) return Response.json({ corpid: 'corp-a', userid: 'user-a' });
    if (url.pathname.endsWith('get_auth_info')) { assert.deepEqual(JSON.parse(init.body), { auth_corpid: 'corp-a', permanent_code: 'synthetic-permanent' }); return Response.json(grant); }
    if (url.pathname.endsWith('get_admin_list')) return Response.json({ admin: [{ userid: 'user-a', auth_type: 1 }] });
    throw new Error('UNEXPECTED_REQUEST');
  };
  const result = await provider.readAdministratorProof({ suiteId: 'synthetic-suite', corpId: 'corp-a', permanentCode: 'synthetic-permanent', code: 'synthetic-code' }, fetcher);
  assert.equal(result.agentId, '1000014'); assert.equal(result.userId, 'user-a');
  assert.equal(calls.length, 3); assert.ok(calls.every(p => !p.includes('get_permanent_code')));
  assert.doesNotMatch(JSON.stringify(result), /synthetic-(?:code|token|permanent)/);
});
test('wrong suite rejected before any request', async () => {
  await assert.rejects(provider.readAdministratorProof({ suiteId: 'wrong', corpId: 'corp-a', permanentCode: 'secret', code: 'code' }, async () => { throw new Error('NETWORK_MUST_NOT_RUN'); }), /SUITE_ID_MISMATCH/);
});
test('wrong OAuth corporation stops before grant and administrator lookup', async () => {
  let calls = 0;
  await assert.rejects(provider.readAdministratorProof({ suiteId: 'synthetic-suite', corpId: 'corp-a', permanentCode: 'secret', code: 'code' }, async () => {
    calls++; return Response.json({ corpid: 'corp-b', userid: 'user-a' });
  }), /CORP_ID_MISMATCH/);
  assert.equal(calls, 1);
});
test('provider failures do not include raw response secrets and are not retried', async () => {
  let calls = 0;
  await assert.rejects(provider.readAdministratorProof({ suiteId: 'synthetic-suite', corpId: 'corp-a', permanentCode: 'secret', code: 'code' }, async () => {
    calls++; return Response.json({ errcode: 40029, errmsg: 'SENSITIVE_PROVIDER_TEXT' });
  }), error => error.code === 'WECOM_40029' && !String(error).includes('SENSITIVE'));
  assert.equal(calls, 1);
});
test('controlled token acquisition refuses stale tickets; existing cache reused', async () => {
  let age = 31 * 60000, calls = 0;
  const client = load('lib/wecom/provider-client.ts', {
    '@/lib/prisma': { prisma: { wecomSuiteCredential: { findUnique: async () => ({ ticketUpdatedAt: new Date(Date.now() - age), suiteTicketCiphertext: 'cipher' }) } } },
    '@/lib/wecom/secret-store': { decryptWecomCredential: () => 'synthetic-ticket' }
  });
  client.clearWecomProviderCaches();
  const fetcher = async () => { calls++; return Response.json({ suite_access_token: 'synthetic-cached', expires_in: 7200 }); };
  await assert.rejects(client.getSuiteAccessToken(fetcher, { requireFreshTicket: true }), e => e.code === 'SUITE_TICKET_EXPIRED');
  assert.equal(calls, 0); age = 1000;
  assert.equal(await client.getSuiteAccessToken(fetcher, { requireFreshTicket: true }), 'synthetic-cached');
  age = 31 * 60000;
  assert.equal(await client.getSuiteAccessToken(fetcher, { requireFreshTicket: true }), 'synthetic-cached');
  assert.equal(calls, 1); client.clearWecomProviderCaches();
});
