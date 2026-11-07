const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
const { chromium } = require('playwright');
const { loadTypescriptModule } = require('./typescript-module-loader');
const root = path.resolve(__dirname, '..');
const database = new URL(process.env.DATABASE_URL || '');
assert.equal(database.hostname, '127.0.0.1'); assert.equal(database.pathname, '/marketclaw_admin_recovery_test');
assert.notEqual(process.env.NODE_ENV, 'production');
const base = 'http://127.0.0.1:33531';
const work = path.join(root, 'acceptance-artifacts', 'admin-verification-browser');
const runId = randomBytes(8).toString('hex');
const suiteId = `browser-suite-${runId}`, corpId = `browser-corp-${runId}`;
Object.assign(process.env, { AUTH_MODE: 'required', WECOM_SUITE_ID: suiteId, WECOM_SUITE_SECRET: 'synthetic-suite-secret',
  WECOM_APP_ORIGIN: base, MARKETCLAW_SESSION_SECRET: randomBytes(48).toString('hex'),
  WECOM_CREDENTIAL_ENCRYPTION_KEY: randomBytes(32).toString('base64'), MARKETCLAW_NEXT_DIST_DIR: '.next-admin-verification' });
const db = new PrismaClient();
const load = file => loadTypescriptModule(path.join(root, file));
const secrets = load('lib/wecom/secret-store.ts');
const sessions = load('lib/auth/session.ts');
let server, browser, serverOutput = '';
const originalTsconfig = fs.readFileSync(path.join(root, 'tsconfig.json'));
const originalNextEnv = fs.readFileSync(path.join(root, 'next-env.d.ts'));
const checks = [];
const mark = name => { checks.push(name); console.log(JSON.stringify({ name, status: 'PASS_TEST' })); };
async function main() {
  fs.mkdirSync(work, { recursive: true });
  const enterprise = await db.enterprise.create({ data: { name: '合成企业 · 管理员核验' } });
  const passwordHash = await load('lib/auth/production-credentials.ts').hashUserPassword(randomBytes(24).toString('hex'));
  const identity = await db.unifiedUser.create({ data: { name: 'Synthetic admin', email: `browser-${runId}@test.invalid`, passwordHash } });
  const admin = await db.platformAdmin.create({ data: { identityId: identity.id, email: identity.email, name: identity.name, passwordHash } });
  const impersonation = await db.platformImpersonationSession.create({ data: { platformAdminId: admin.id, enterpriseId: enterprise.id } });
  await db.wecomSuiteCredential.create({ data: { suiteId, suiteTicketCiphertext: secrets.encryptWecomCredential('synthetic-ticket'), ticketUpdatedAt: new Date() } });
  await db.wecomAuthorization.create({ data: { suiteId, corpId, enterpriseId: enterprise.id,
    agentId: '1000002', permanentCodeCiphertext: secrets.encryptWecomCredential('synthetic-old'), authorizationStatus: 'cancelled',
    authorizedAt: new Date(Date.now() - 180000), cancelledAt: new Date(Date.now() - 120000) } });
  await db.wecomAuthorizationAttempt.create({ data: { suiteId, corpId, corpName: enterprise.name, status: 'exchanged',
    authCodeHash: createHash('sha256').update(runId).digest('hex'), permanentCodeCiphertext: secrets.encryptWecomCredential('synthetic-current'),
    expiresAt: new Date(Date.now() - 20000), createdAt: new Date(Date.now() - 60000) } });
  const preload = path.join(work, 'synthetic-provider.cjs');
  fs.writeFileSync(preload, `const original=global.fetch; global.fetch=async(input,init)=>{
    const u=new URL(typeof input==='string'||input instanceof URL?input:input.url);
    if(u.hostname!=='qyapi.weixin.qq.com') return original(input,init);
    const p=u.pathname;
    if(p.endsWith('/get_suite_token')) return Response.json({suite_access_token:'synthetic-token',expires_in:7200});
    if(p.endsWith('/getuserinfo3rd')) return Response.json({corpid:${JSON.stringify(corpId)},userid:'synthetic-admin'});
    if(p.endsWith('/get_auth_info')) return Response.json({auth_corp_info:{corpid:${JSON.stringify(corpId)},corp_name:'Synthetic company'},auth_info:{agent:[{agentid:1000014,auth_mode:0}]}});
    if(p.endsWith('/get_admin_list')) return Response.json({admin:[{userid:'synthetic-admin',auth_type:1}]});
    throw new Error('UNEXPECTED_SYNTHETIC_PROVIDER_CALL'); };`);
  server = spawn(process.execPath, ['--require', preload, 'node_modules/next/dist/bin/next', 'dev', '--webpack', '-H', '127.0.0.1', '-p', '33531'], {
    cwd: root, env: { ...process.env, NODE_OPTIONS: `--require="${preload.replace(/\\/g, '/')}"` }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', data => { serverOutput += data; }); server.stderr.on('data', data => { serverOutput += data; });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('LOCAL_SERVER_EXITED');
    try { if ((await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2000) })).status === 200) break; } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  const token = await sessions.createPlatformImpersonationSession({ email: admin.email, enterpriseId: enterprise.id,
    impersonationId: impersonation.id, startedAt: impersonation.startedAt.getTime(), authVersion: 0 });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: sessions.MARKETCLAW_SESSION_COOKIE, value: token, url: base }]);
  const page = await context.newPage();
  page.setDefaultTimeout(30000); page.setDefaultNavigationTimeout(60000);
  if (process.env.ADMIN_PHONE_ACCEPTANCE === '1') {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 MicroMessenger wxwork' });
    const mobile = await phone.newPage();
    await mobile.goto(`${base}/admin/wecom-identity`, { waitUntil: 'networkidle' });
    assert.equal(new URL(mobile.url()).pathname, '/wecom/admin-identity');
    assert.equal(await mobile.getByLabel('密码', { exact: true }).count(), 0);
    mark('PHONE_WITHOUT_PLATFORM_COOKIE_NO_PASSWORD_REDIRECT');
    await page.goto(`${base}/admin/wecom-identity`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '生成手机核验链接' }).click();
    const link = await page.getByLabel('复制到管理员手机企业微信').inputValue();
    const challenge = new URLSearchParams(new URL(link).hash.slice(1)).get('challenge');
    assert.ok(challenge); assert.equal(new URL(link).search, '');
    mark('AUTHENTICATED_DESKTOP_ISSUES_TENANT_BOUND_FRAGMENT_LINK');
    const crossOrigin = await phone.request.post(`${base}/api/wecom/admin-identity/mobile/start`, {
      headers: { origin: 'https://attacker.invalid' }, form: { challenge } });
    assert.equal(crossOrigin.status(), 403);
    mark('CROSS_ORIGIN_PHONE_CLAIM_REJECTED_WITHOUT_CONSUMPTION');
    let phoneCallback;
    // Only Tencent is simulated; actual local phone start/cookies/callback are used.
    await mobile.route('https://open.weixin.qq.com/**', async route => {
      const url = new URL(route.request().url());
      assert.equal(url.searchParams.get('scope'), 'snsapi_base'); assert.equal(url.searchParams.get('appid'), suiteId);
      assert.equal(url.searchParams.get('redirect_uri'), `${base}/api/wecom/admin-identity/mobile/callback`);
      phoneCallback = `${base}/api/wecom/admin-identity/mobile/callback?state=${url.searchParams.get('state')}&code=synthetic-phone-${runId}`;
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<p>SIMULATED_TENCENT_PHONE_IDENTITY</p>' });
    });
    await mobile.goto(link, { waitUntil: 'domcontentloaded' });
    await mobile.getByText('SIMULATED_TENCENT_PHONE_IDENTITY').waitFor({ timeout: 90000 });
    assert.ok(phoneCallback);
    const phoneCookies = await phone.cookies(base);
    assert.equal(phoneCookies.some(c => c.name === sessions.MARKETCLAW_SESSION_COOKIE), false);
    assert.ok(phoneCookies.some(c => c.name === 'marketclaw_wecom_admin_phone' && c.httpOnly));
    const replay = await phone.request.post(`${base}/api/wecom/admin-identity/mobile/start`, { headers: { origin: base }, form: { challenge } });
    assert.equal(replay.status(), 403);
    mark('PHONE_COOKIE_ISOLATED_AND_CHALLENGE_CANNOT_BE_REUSED');
    await mobile.goto(phoneCallback, { waitUntil: 'networkidle' });
    await mobile.getByText('核验完成，结果已关联发起核验的后台会话。请通知平台负责人。').waitFor({ timeout: 90000 });
    assert.equal(await mobile.getByRole('button', { name: '确认恢复本企业连接' }).count(), 0);
    assert.equal(new URL(mobile.url()).search, '');
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await mobile.screenshot({ path: path.join(work, 'phone-identity-only.png'), fullPage: true });
    const forbidden = await phone.request.post(`${base}/api/wecom/admin-identity/confirm`, {
      headers: { origin: base }, form: { confirmation: 'restore-installed-authorization' } });
    assert.equal(forbidden.status(), 401);
    mark('PHONE_OAUTH_SUCCESS_NO_PLATFORM_SESSION_OR_RECOVERY_PERMISSION');
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: '确认恢复已安装应用的连接' }).waitFor();
    mark('RESULT_BOUND_TO_ORIGINAL_AUTHENTICATED_DESKTOP');
    await mobile.goto(phoneCallback, { waitUntil: 'networkidle' });
    await mobile.getByRole('alert').waitFor();
    mark('DUPLICATE_CALLBACK_NOT_REEXCHANGED_OR_SHOWN_AS_SUCCESS');
    const authorization = await db.wecomAuthorization.findUniqueOrThrow({ where: { suiteId_corpId: { suiteId, corpId } } });
    assert.equal(authorization.authorizationStatus, 'cancelled'); assert.equal(authorization.agentId, '1000002');
    assert.equal(await db.wecomAuthorizationAttempt.count({ where: { suiteId, status: 'exchanged' } }), 1);
    for (const model of ['accountAuditEvent', 'user', 'wecomEmployeeBinding', 'wecomTenantBindingIntent'])
      assert.equal(await db[model].count({ where: { enterpriseId: enterprise.id } }), 0);
    mark('IDENTITY_FLOW_NO_ACCOUNT_BINDING_INTENT_AUTHORIZATION_OR_AUDIT_WRITES');
    await db.platformImpersonationSession.update({ where: { id: impersonation.id }, data: { endedAt: new Date() } });
    await mobile.goto(`${base}/wecom/admin-identity`, { waitUntil: 'networkidle' });
    assert.equal(await mobile.getByText('已验证', { exact: true }).count(), 0);
    mark('SPONSOR_REVOCATION_HIDES_PHONE_PROOF');
    await phone.close(); await context.close();
    fs.writeFileSync(path.join(work, 'phone-result.json'), JSON.stringify({ status: 'PASS_TEST', checks,
      simulatedTencent: true, realPhoneAcceptance: 'NOT_VERIFIED', productionModified: false }, null, 2));
    return;
  }
  let callback;
  // Exercise the real local POST, inspect its official redirect, then simulate
  // only the provider page. No browser/network request is sent to Tencent.
  await page.route(`${base}/api/wecom/admin-identity/start`, async route => {
    const response = await route.fetch({ maxRedirects: 0, timeout: 30000 });
    assert.equal(response.status(), 303);
    const url = new URL(response.headers().location);
    assert.equal(url.origin, 'https://open.weixin.qq.com');
    assert.equal(url.searchParams.get('appid'), suiteId); assert.equal(url.searchParams.get('scope'), 'snsapi_base');
    assert.equal(url.searchParams.get('redirect_uri'), `${base}/api/wecom/admin-identity/callback`);
    callback = `${base}/api/wecom/admin-identity/callback?state=${url.searchParams.get('state')}&code=synthetic-browser-code-${runId}`;
    const headers = { ...response.headers(), 'content-type': 'text/html' }; delete headers.location;
    await route.fulfill({ status: 200, headers, body: '<!doctype html><p>SIMULATED_TENCENT_OAUTH</p>' });
  });
  await page.goto(`${base}/admin/wecom-identity`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.getByRole('heading', { name: '企业微信管理员核验', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '确认恢复本企业连接' }).count(), 0);
  mark('INITIAL_MOBILE_PAGE_HAS_NO_RECOVERY_ACTION');
  await page.getByRole('button', { name: '核验我的应用管理员身份' }).click();
  await page.getByText('SIMULATED_TENCENT_OAUTH').waitFor();
  assert.ok(callback); await page.goto(callback, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: '确认恢复已安装应用的连接' }).waitFor({ timeout: 90000 });
  const current = await db.wecomAuthorization.findUniqueOrThrow({ where: { suiteId_corpId: { suiteId, corpId } } });
  assert.equal(current.authorizationStatus, 'cancelled');
  assert.equal(await db.accountAuditEvent.count({ where: { enterpriseId: enterprise.id } }), 0);
  assert.equal(await db.user.count({ where: { enterpriseId: enterprise.id } }), 0);
  assert.equal(await db.wecomTenantBindingIntent.count({ where: { enterpriseId: enterprise.id } }), 0);
  mark('REAL_LOCAL_OAUTH_CALLBACK_READ_ONLY_SYNTHETIC_PROVIDER');
  assert.ok(!(await page.url()).includes('code='));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: path.join(work, 'mobile-confirmation.png'), fullPage: true });
  mark('MOBILE_LAYOUT_AND_CLEAN_CALLBACK_REDIRECT');
  await page.getByRole('button', { name: '确认恢复本企业连接' }).click();
  assert.equal((await db.wecomAuthorization.findUniqueOrThrow({ where: { suiteId_corpId: { suiteId, corpId } } })).authorizationStatus, 'cancelled');
  mark('UNCHECKED_CONSENT_CANNOT_SUBMIT');
  const csrf = await context.request.post(`${base}/api/wecom/admin-identity/confirm`, { headers: { origin: 'https://attacker.invalid' }, form: { confirmation: 'restore-installed-authorization' } });
  assert.equal(csrf.status(), 403); mark('CROSS_ORIGIN_CONFIRMATION_REJECTED');
  await page.getByRole('checkbox').check(); await page.getByRole('button', { name: '确认恢复本企业连接' }).click();
  await page.getByRole('status').filter({ hasText: '恢复事务已完成' }).waitFor({ timeout: 30000 });
  const active = await db.wecomAuthorization.findUniqueOrThrow({ where: { suiteId_corpId: { suiteId, corpId } } });
  assert.equal(active.authorizationStatus, 'active'); assert.equal(active.agentId, '1000014');
  assert.equal(await db.accountAuditEvent.count({ where: { enterpriseId: enterprise.id } }), 1);
  mark('EXPLICIT_BROWSER_CONSENT_COMMITS_WITH_AUDIT');
  await page.goto(callback, { waitUntil: 'networkidle' });
  assert.equal(await db.accountAuditEvent.count({ where: { enterpriseId: enterprise.id } }), 1);
  assert.equal(await db.wecomAuthorizationAttempt.count({ where: { suiteId, status: 'exchanged' } }), 1);
  mark('CALLBACK_REPLAY_NO_EXTRA_RECOVERY_OR_OLD_CODE_CONSUMPTION');
  await context.close();
  const anonymous = await browser.newContext(); const anonymousPage = await anonymous.newPage();
  const denied = await anonymousPage.goto(`${base}/api/wecom/admin-identity/start`);
  assert.equal(denied.status(), 401); mark('ANONYMOUS_ACCESS_REJECTED'); await anonymous.close();
  fs.writeFileSync(path.join(work, 'result.json'), JSON.stringify({ status: 'PASS_TEST', checks,
    simulatedTencent: true, realPhoneAcceptance: 'NOT_VERIFIED', productionModified: false }, null, 2));
}
main().catch(error => { console.error(JSON.stringify({ status: 'FAIL', error: error.message, stack: error.stack?.split('\n').slice(0, 3) })); process.exitCode = 1; })
  .finally(async () => {
    if (browser) await browser.close();
    if (server && server.exitCode === null) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 10000 });
      else server.kill('SIGTERM');
    }
    fs.writeFileSync(path.join(work, 'server.log'), serverOutput.replace(/([?&](?:code|state)=)[^&\s]*/g, '$1[REDACTED]'));
    fs.rmSync(path.join(work, 'synthetic-provider.cjs'), { force: true });
    fs.writeFileSync(path.join(root, 'tsconfig.json'), originalTsconfig);
    fs.writeFileSync(path.join(root, 'next-env.d.ts'), originalNextEnv);
    await db.$disconnect();
  });
