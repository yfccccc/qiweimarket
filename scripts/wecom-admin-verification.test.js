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

const sponsor = () => ({ platformAdminId: 'platform-a', identityId: 'identity-a', impersonationId: 'impersonation-a',
  authVersion: 2, impersonationStartedAt: Date.now() - 10000, sessionExpiresAt: Date.now() + 60000 });
test('separate phone cookie verifies identity without granting the originating platform session', () => {
  const item = sessions.createAdminPhoneVerification(target, cookie, sponsor());
  const issued = sessions.claimAdminPhoneInvitation(item.phone.invitation);
  assert.notEqual(issued.cookie, cookie);
  assert.equal(sessions.readAdminPhoneVerification(issued.cookie), item);
  assert.throws(() => sessions.readAdminVerification(item.id, issued.cookie, target.enterpriseId));
  assert.throws(() => sessions.claimAdminOAuth(item.id, item.id, cookie, target.enterpriseId, 'bypass-phone'));
  assert.equal(sessions.claimAdminPhoneOAuth(item.id, issued.cookie, 'phone-code-once'), item);
  Object.assign(item, { phase: 'verified', userId: 'official-user', agentId: '1000014', verifiedAt: Date.now() });
  assert.equal(sessions.readAdminVerification(item.id, cookie, target.enterpriseId), item);
  assert.throws(() => sessions.readAdminVerification(item.id, 'other-platform', target.enterpriseId));
  assert.throws(() => sessions.readAdminVerification(item.id, cookie, 'other-tenant'));
});
test('phone invitation, browser proof, and OAuth code reject tampering and replay', () => {
  const item = sessions.createAdminPhoneVerification(target, cookie, sponsor());
  const invite = item.phone.invitation;
  assert.throws(() => sessions.claimAdminPhoneInvitation(invite.slice(0, -1) + (invite.endsWith('0') ? '1' : '0')));
  const { cookie: phone } = sessions.claimAdminPhoneInvitation(invite);
  assert.throws(() => sessions.claimAdminPhoneInvitation(invite), /REPLAY/);
  assert.throws(() => sessions.claimAdminPhoneOAuth(item.id, item.id, 'code'));
  assert.throws(() => sessions.claimAdminPhoneOAuth('wrong-state', phone, 'code'));
  assert.throws(() => sessions.claimAdminPhoneOAuth(item.id, phone, ''), /INVALID/);
  assert.throws(() => sessions.claimAdminPhoneOAuth(item.id, phone, 'phone-code-once'), /REPLAY/);
  sessions.claimAdminPhoneOAuth(item.id, phone, 'phone-code-two');
  assert.throws(() => sessions.claimAdminPhoneOAuth(item.id, phone, 'phone-code-three'), /REPLAY/);
});
test('phone verification expires with sponsoring session, not a fresh five-minute extension', () => {
  const now = Date.now();
  const item = sessions.createAdminPhoneVerification(target, cookie, { ...sponsor(), sessionExpiresAt: now + 1000 }, now);
  const { cookie: phone } = sessions.claimAdminPhoneInvitation(item.phone.invitation, now);
  assert.equal(item.expiresAt, now + 1000);
  assert.throws(() => sessions.claimAdminPhoneOAuth(item.id, phone, 'expired-code', now + 1000));
  assert.throws(() => sessions.createAdminPhoneVerification(target, cookie, { ...sponsor(), sessionExpiresAt: now }, now));
});
test('phone sponsor rechecks live platform privilege, auth version and exact impersonation without writes', async () => {
  let admin = { id: 'platform-a' }, ended = false, status = 'active', wrongStart = false;
  const context = sponsor();
  const item = sessions.createAdminPhoneVerification(target, cookie, context);
  const service = load('lib/wecom/admin-phone-verification.ts', { '@/lib/prisma': { prisma: {
    platformAdmin: { findFirst: async ({ where }) => { assert.equal(where.identity.authVersion, 2); assert.equal(where.identity.mustChangePassword, false); return admin; } },
    platformImpersonationSession: { findFirst: async ({ where }) => {
      assert.equal(where.enterpriseId, target.enterpriseId); assert.equal(where.endedAt, null);
      return ended ? null : { startedAt: new Date(context.impersonationStartedAt + (wrongStart ? 1 : 0)), enterprise: { enterpriseStatus: status } };
    } }
  } } });
  await service.assertAdminPhoneSponsor(item);
  admin = null; await assert.rejects(service.assertAdminPhoneSponsor(item), /SPONSOR_REVOKED/);
  admin = { id: 'platform-a' }; ended = true; await assert.rejects(service.assertAdminPhoneSponsor(item), /SPONSOR_REVOKED/);
  ended = false; status = 'disabled'; await assert.rejects(service.assertAdminPhoneSponsor(item), /SPONSOR_REVOKED/);
  status = 'active'; wrongStart = true; await assert.rejects(service.assertAdminPhoneSponsor(item), /SPONSOR_REVOKED/);
});

test('public phone routes enforce one claim, cookie, state, and one provider call; no platform login cookie', async () => {
  const { NextRequest, NextResponse } = require('next/server');
  let providerCalls = 0, sponsorCalls = 0, revoked = false;
  const overrides = {
    '@/lib/wecom/admin-verification-http': { verificationFailure: () => NextResponse.json({ code: 'REJECTED' }, { status: 403 }), verificationErrorCode: () => 'ADMIN_VERIFICATION_REJECTED' },
    '@/lib/wecom/admin-phone-verification': { adminPhoneOrigin: () => 'https://verification.invalid', ADMIN_PHONE_PAGE: '/wecom/admin-identity',
      adminPhoneOAuthUrl: item => `https://open.weixin.qq.com/connect/oauth2/authorize?state=${item.id}`,
      assertAdminPhoneSponsor: async () => { sponsorCalls++; if (revoked) throw new Error('ADMIN_VERIFICATION_SPONSOR_REVOKED'); } },
    '@/lib/wecom/installed-recovery': { verifyInstalledAdministrator: async item => { providerCalls++; item.phase = 'verified'; } }
  };
  const start = load('app/api/wecom/admin-identity/mobile/start/route.ts', overrides);
  const callback = load('app/api/wecom/admin-identity/mobile/callback/route.ts', overrides);
  const item = sessions.createAdminPhoneVerification(target, cookie, sponsor());
  const request = (origin, challenge, extra = '') => new NextRequest('https://verification.invalid/api/wecom/admin-identity/mobile/start', {
    method: 'POST', headers: { origin, 'content-type': 'application/x-www-form-urlencoded' }, body: `challenge=${challenge}${extra}` });
  assert.equal((await start.POST(request('https://wrong.invalid', item.phone.invitation))).status, 403);
  assert.equal((await start.POST(request('https://verification.invalid', 'x'.repeat(201)))).status, 403);
  assert.equal((await start.POST(request('https://verification.invalid', item.phone.invitation, '&tenant=other'))).status, 403);
  const response = await start.POST(request('https://verification.invalid', item.phone.invitation));
  assert.equal(response.status, 200);
  assert.doesNotMatch(response.headers.get('set-cookie'), /marketclaw_v1_session/);
  const phone = response.cookies.get(sessions.ADMIN_PHONE_COOKIE).value;
  assert.equal((await start.POST(request('https://verification.invalid', item.phone.invitation))).status, 403);
  const cb = (query, value = phone) => new NextRequest(`https://verification.invalid/api/wecom/admin-identity/mobile/callback?${query}`, {
    headers: { cookie: `${sessions.ADMIN_PHONE_COOKIE}=${value}` } });
  await callback.GET(cb(`state=${item.id}&code=phone-route-code`, 'wrong'));
  await callback.GET(cb(`state=${item.id}&code=phone-route-code&code=extra`));
  assert.equal(providerCalls, 0);
  const result = await callback.GET(cb(`state=${item.id}&code=phone-route-code`));
  assert.equal(result.status, 303); assert.equal(new URL(result.headers.get('location')).search, '');
  assert.equal(result.headers.get('set-cookie'), null);
  assert.equal(providerCalls, 1); assert.equal(item.phase, 'verified');
  const replay = await callback.GET(cb(`state=${item.id}&code=phone-route-code`));
  assert.equal(new URL(replay.headers.get('location')).search, '?result=failed'); assert.equal(providerCalls, 1);
  const other = sessions.createAdminPhoneVerification(target, cookie, sponsor());
  const issued = sessions.claimAdminPhoneInvitation(other.phone.invitation);
  revoked = true;
  await callback.GET(cb(`state=${other.id}&code=revoked-code`, issued.cookie));
  assert.equal(other.phase, 'failed'); assert.equal(providerCalls, 1); assert.ok(sponsorCalls >= 4);
});
