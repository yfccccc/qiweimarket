// Real workspace + SDK package, synthetic native bridge and provider responses.
// PASS_LOCAL only: this is NOT a real WeCom external ID or A→B→A acceptance.
const assert = require('node:assert/strict');
const path = require('node:path');
exports.checkContextBrowser = async function ({ browser, base, email, password, customers, root }) {
  assert.equal(new URL(base).hostname, '127.0.0.1');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 wxwork/4.1.36 MicroMessenger/8.0' });
  await context.addInitScript(() => {
    window.testExternal = 'synthetic-a';
    window.testBridgeCalls = [];
    window.WeixinJSBridge = { on() {}, invoke(method, params, callback) {
      window.testBridgeCalls.push(method);
      if (method === 'getCurExternalContact') return callback({ err_msg: `${method}:ok`, userId: window.testExternal });
      if (method === 'getContext') return callback({ err_msg: `${method}:ok`, entry: 'single_chat_tools' });
      callback({ err_msg: `${method}:ok` });
    } };
  });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const mapped = new Map([['synthetic-b', customers[1].id]]);
  const requests = []; let creates = 0; let delayed, started;
  await page.route('**/api/wecom/js-sdk-signature', route => route.fulfill({ json: { corpId: 'synthetic-corp', suiteId: 'synthetic-suite', agentId: '1', timestamp: 1, nonceStr: 'synthetic', signature: 'synthetic' } }));
  await page.route('**/api/sales/context', async route => {
    const body = route.request().postDataJSON(); requests.push(body);
    if (body.action === 'create') { creates++; mapped.set(body.externalUserId, customers[0].id); }
    const customerId = mapped.get(body.externalUserId) || '';
    if (delayed && body.externalUserId === 'synthetic-a') { started(); await delayed; }
    await route.fulfill({ json: { status: customerId ? 'MATCHED' : 'NEW_CUSTOMER', externalUserId: body.externalUserId, customerId, customerName: body.externalUserId === 'synthetic-a' ? '模拟客户甲' : '模拟客户乙' } });
  });
  await page.goto(base + '/login?redirect=/wecom-sidebar/reply');
  await page.getByLabel('邮箱', { exact: true }).fill(email); await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByText('当前客户：模拟客户甲', { exact: true }).waitFor();
  await page.getByText('状态：尚未建档', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '手动选择客户', exact: true }).count(), 0);
  assert.equal(creates, 0);
  await page.screenshot({ path: path.join(root, 'docs/acceptance/20260923-context-new-local.png'), fullPage: true });
  console.log('PASS_LOCAL real component + synthetic SDK identity shows named unfiled customer, no implicit create/manual selection');
  await page.getByRole('button', { name: '建立客户档案', exact: true }).click();
  await page.locator('[data-context-status="MATCHED"]').waitFor(); assert.equal(creates, 1);
  for (const label of ['智能回复', '参谋部', '武器库', '跟进记录']) {
    await page.getByRole('navigation', { name: '销售功能' }).getByRole('button', { name: label, exact: true }).click();
    await page.getByText('当前客户：模拟客户甲', { exact: true }).waitFor();
  }
  assert.ok(await page.evaluate(() => window.testBridgeCalls.includes('getCurExternalContact')));
  console.log('PASS_LOCAL explicit create and four internal tabs retain SDK-derived identity');
  async function switchTo(id, label) {
    await page.evaluate(id => { window.testExternal = id; window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }, id);
    await page.getByText(`当前客户：${label}`, { exact: true }).waitFor();
  }
  await switchTo('synthetic-b', '模拟客户乙');
  await switchTo('synthetic-a', '模拟客户甲');
  assert.equal(creates, 1);
  console.log('PASS_LOCAL synthetic A→B→A re-resolves without duplicate creation');
  let release;
  delayed = new Promise(resolve => { release = resolve; });
  const pending = new Promise(resolve => { started = resolve; });
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await pending;
  await switchTo('synthetic-b', '模拟客户乙');
  const finished = page.waitForResponse(response => response.url().endsWith('/api/sales/context') && response.request().postDataJSON().externalUserId === 'synthetic-a');
  release(); await finished; delayed = null;
  await page.getByText('当前客户：模拟客户乙', { exact: true }).waitFor();
  assert.equal(await page.getByText('当前客户：模拟客户甲', { exact: true }).count(), 0);
  console.log('PASS_LOCAL delayed A resolution cannot overwrite current B');
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  await page.screenshot({ path: path.join(root, 'docs/acceptance/20260923-context-matched-local.png'), fullPage: true });
  assert.equal(errors.length, 0, errors.join('\n'));
  assert.ok(requests.every(r => !r.enterpriseId));
  console.log('PASS_LOCAL responsive layout, no runtime errors or client tenant parameter');
  await context.close();
};
