const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { loadTypescriptModule } = require('./typescript-module-loader');
process.env.MARKETCLAW_SESSION_SECRET = randomBytes(48).toString('base64url');
const sessions = loadTypescriptModule(path.resolve(__dirname, '../lib/auth/session.ts'));
const context = { suiteId: 'suite-a', corpId: 'corp-a', enterpriseId: 'tenant-a', memberAuthVersion: 7, correlation: '0123456789abcdef' };
test('WeCom scope is signed, carries separate versions and retains expiry protection', async () => {
  const now = Date.now();
  const token = await sessions.createMarketClawSession('synthetic@example.invalid', 'enterprise', now, 11, false, context);
  const claims = await sessions.verifyMarketClawSession(token, now);
  assert.equal(claims.authVersion, 11); assert.deepEqual(claims.wecom, context);
  const [payload, signature] = token.split('.');
  const changed = JSON.parse(Buffer.from(payload, 'base64url').toString()); changed.wecom.corpId = 'corp-b';
  assert.equal(await sessions.verifyMarketClawSession(`${Buffer.from(JSON.stringify(changed)).toString('base64url')}.${signature}`, now), null);
  assert.equal(await sessions.verifyMarketClawSession(token, now + sessions.MARKETCLAW_SESSION_MAX_AGE_SECONDS * 1000), null);
});
test('malformed WeCom scope and non-enterprise subjects cannot pass signature-only parsing', async () => {
  for (const bad of [{ ...context, memberAuthVersion: -1 }, { ...context, memberAuthVersion: 1.2 }, { ...context, corpId: '' }, { ...context, correlation: 'raw-private-state' }, { ...context, enterpriseId: null }]) {
    const token = await sessions.createMarketClawSession('synthetic@example.invalid', 'enterprise', Date.now(), 0, false, bad);
    assert.equal(await sessions.verifyMarketClawSession(token), null);
  }
  const token = await sessions.createMarketClawSession('synthetic@example.invalid', 'platform', Date.now(), 0, false, context);
  assert.equal(await sessions.verifyMarketClawSession(token), null);
});
test('ordinary website and platform sessions retain their current claims and forced-change state', async () => {
  for (const subject of ['enterprise', 'platform']) {
    const token = await sessions.createMarketClawSession('synthetic@example.invalid', subject, Date.now(), 5, true);
    const claims = await sessions.verifyMarketClawSession(token);
    assert.equal(claims.subject, subject); assert.equal(claims.authVersion, 5);
    assert.equal(claims.mustChangePassword, true); assert.equal(claims.wecom, undefined);
  }
});
