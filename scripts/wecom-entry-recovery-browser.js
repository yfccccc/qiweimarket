// Actual production-mode pages and isolated PostgreSQL writes. Native SDK failures
// and chat IDs below are synthetic; this does not certify a real WeCom session.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const database = new URL(process.env.DATABASE_URL || '');
assert.equal(database.hostname, '127.0.0.1'); assert.equal(database.port, '55447');
assert.equal(database.pathname, '/customer_handover_test');
const f = JSON.parse(fs.readFileSync('.local-customer-test/fixture.json', 'utf8'));
const db = new PrismaClient(), base = 'http://127.0.0.1:3214';
const out = 'docs/acceptance/2026-10-23-wecom-entry';
async function main() {
  const results = [], before = await db.customer.findUniqueOrThrow({ where: { id: f.customerId } });
  let validWrite;
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const historyBefore = await db.battleRecord.findMany({ where: { customerId: f.customerId }, select: { id: true, operator: true, operatorUserId: true, createdAt: true, originalCommunication: true } });
  try {
    async function login(user, width, native = false) {
      const context = await browser.newContext({ viewport: { width, height: 950 }, timezoneId: 'Asia/Shanghai' });
      // Only simulate the client SDK branch. HTTP remains an ordinary browser:
      // the real WeCom OAuth entry is neither bypassed nor claimed as verified.
      if (native) await context.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 wxwork/4.1.36 MicroMessenger/8.0', configurable: true }));
      const page = await context.newPage(); page.setDefaultTimeout(25000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(base + '/login?redirect=/wecom-sidebar/advisor');
      await page.getByLabel('邮箱', { exact: true }).fill(user.email);
      await page.getByLabel('密码', { exact: true }).fill(f.password);
      const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/auth/login');
      await page.getByRole('button', { name: '登录', exact: true }).click();
      assert.equal((await response).status(), 200, 'password form login must succeed');
      await page.waitForURL(url => url.pathname === '/wecom-sidebar/advisor');
      await page.locator('main').waitFor();
      return { context, page, errors };
    }
    for (const [user, width] of [[f.admin, 1440], [f.li, 390]]) {
      const { context, page, errors } = await login(user, width);
      await page.getByText('尚未选择客户。请先手动选择本企业客户，或从客户会话识别后查看档案。', { exact: true }).waitFor();
      assert.equal(await page.getByRole('heading', { name: /AI判断|建议行动/ }).count(), 0);
      await page.getByRole('button', { name: '手动选择客户', exact: true }).click();
      await page.getByRole('combobox', { name: '手动选择客户' }).selectOption(f.customerId);
      await page.getByText('当前负责人：小李', { exact: false }).waitFor();
      assert.equal(await page.getByText('分配 / 调整负责人', { exact: true }).count(), user.role === 'admin' ? 1 : 0);
      await page.getByRole('button', { name: /^跟进记录/ }).click();
      const content = `入口修复验收 ${user.name} ${randomUUID()}\n实际线下沟通：仅本地模拟内容。`;
      await page.getByLabel('已发生的沟通内容', { exact: true }).fill(content);
      await page.getByRole('button', { name: '直接人工记录', exact: true }).click();
      await page.getByLabel('本次实际结果', { exact: true }).fill('本地模拟沟通完成；不代表真实客户事实');
      await page.getByLabel('下一步动作', { exact: true }).fill(before.nextAction || '按原计划回访');
      if (before.nextFollowUpAt) {
        const date = new Date(before.nextFollowUpAt);
        const local = new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 16);
        await page.getByLabel('下次跟进时间', { exact: true }).fill(local);
      }
      const submitted = page.waitForRequest(r => r.method() === 'POST' && new URL(r.url()).pathname === `/api/customers/${f.customerId}/followups`);
      await page.getByRole('button', { name: '保存跟进记录', exact: true }).click();
      validWrite = (await submitted).postDataJSON();
      await page.getByText('跟进记录已保存，客户下一步已同步更新。', { exact: true }).waitFor();
      const saved = await db.battleRecord.findMany({ where: { customerId: f.customerId, originalCommunication: content } });
      assert.equal(saved.length, 1); assert.equal(saved[0].operatorUserId, user.id); assert.equal(saved[0].operator, user.name);
      await page.goto(base + `/wecom-sidebar/action-log?customerId=${f.customerId}&context=manual`);
      await page.getByText(content, { exact: true }).waitFor();
      await page.getByRole('button', { name: '下一页', exact: true }).click();
      await page.getByText(/第 2 \/ \d+ 页/).waitFor();
      await page.getByLabel('查询原文、记录人或动作').fill(content.split('\n')[0]);
      await page.getByRole('button', { name: '查询记录', exact: true }).click();
      await page.getByText(content, { exact: true }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: `${out}-${width}.png`, fullPage: true });
      await page.getByRole('button', { name: '更换客户', exact: true }).click();
      await page.getByRole('combobox', { name: '手动选择客户' }).selectOption(f.legacyId);
      await page.getByLabel('已发生的沟通内容', { exact: true }).waitFor();
      assert.equal(await page.getByText(content, { exact: true }).count(), 0);
      assert.equal(await page.getByLabel('已发生的沟通内容', { exact: true }).inputValue(), '');
      assert.deepEqual(errors, []); await context.close();
      const fresh = await login(user, width);
      await fresh.page.goto(base + `/wecom-sidebar/action-log?customerId=${f.customerId}&context=manual`);
      await fresh.page.getByText(content, { exact: true }).waitFor(); await fresh.context.close();
      results.push({ role: user.role, width, freshPasswordLogin: 'PASS', manualWriteAndRelogin: 'PASS', historicalPagination: 'PASS', customerSwitchClearsContent: 'PASS' });
    }
    // Real page, real same-tenant GETs/writes, deliberately unavailable SDK signature.
    const synthetic = await login(f.li, 390, true);
    await synthetic.page.route('**/api/wecom/js-sdk-signature', route => route.fulfill({ status: 503, json: { code: 'LICENSE_INVALID' } }));
    await synthetic.page.reload();
    await synthetic.page.locator('[data-error-code="LICENSE_INVALID"]').waitFor();
    assert.equal(await synthetic.page.getByText('当前成员没有访问此客户的权限。', { exact: true }).count(), 0);
    await synthetic.page.getByRole('button', { name: '手动选择客户', exact: true }).click();
    await synthetic.page.getByRole('combobox', { name: '手动选择客户' }).selectOption(f.customerId);
    await synthetic.page.getByText('当前负责人：小李', { exact: false }).waitFor();
    await synthetic.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await synthetic.page.getByRole('button', { name: /^跟进记录/ }).click();
    const fallbackContent = `SDK故障后人工记录 ${randomUUID()}`;
    await synthetic.page.getByLabel('已发生的沟通内容', { exact: true }).fill(fallbackContent);
    assert.equal(await synthetic.page.locator('[data-error-code]').count(), 0);
    await synthetic.page.getByRole('button', { name: '直接人工记录', exact: true }).click();
    await synthetic.page.getByLabel('本次实际结果', { exact: true }).fill('仅本地隔离验收，SDK不可用不妨碍真实人工记录');
    await synthetic.page.getByLabel('下一步动作', { exact: true }).fill(before.nextAction || '按原计划回访');
    if (before.nextFollowUpAt) await synthetic.page.getByLabel('下次跟进时间', { exact: true }).fill(new Date(new Date(before.nextFollowUpAt).getTime() + 8 * 3600000).toISOString().slice(0, 16));
    await synthetic.page.getByRole('button', { name: '保存跟进记录', exact: true }).click();
    await synthetic.page.getByText('跟进记录已保存，客户下一步已同步更新。', { exact: true }).waitFor();
    assert.equal(await db.battleRecord.count({ where: { customerId: f.customerId, originalCommunication: fallbackContent, operatorUserId: f.li.id } }), 1);
    await synthetic.page.screenshot({ path: `${out}-sdk-fallback.png`, fullPage: true });
    try {
      await db.user.update({ where: { id: f.li.id }, data: { enabled: false } });
      const status = await synthetic.page.evaluate(async path => (await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'stale member denied', nextAction: 'denied' }) })).status, `/api/customers/${f.customerId}/followups`);
      assert.equal(status, 401, 'disabled member cannot write through manual fallback');
    } finally { await db.user.update({ where: { id: f.li.id }, data: { enabled: true } }); }
    await synthetic.context.close(); results.push({ sdkFailureManualFallback: 'PASS_LOCAL_SIMULATION', realWecom: 'NOT_VERIFIED' });
    const outsider = await login(f.outsider, 1440);
    for (const route of [`/api/customers/${f.customerId}`, `/api/customers/${f.customerId}/followups`, `/api/sales/followups?customerId=${f.customerId}`]) {
      const status = await outsider.page.evaluate(async path => (await fetch(path)).status, route);
      assert.equal(status, 404, `cross-enterprise GET ${route}`);
    }
    const deniedWrite = await outsider.page.evaluate(async ({ path, body }) => (await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status, { path: `/api/customers/${f.customerId}/followups`, body: { ...validWrite, content: 'foreign denied' } });
    assert.equal(deniedWrite, 404, 'cross-enterprise POST followup');
    await outsider.context.close();
    for (const original of historyBefore) {
      const after = await db.battleRecord.findUniqueOrThrow({ where: { id: original.id }, select: { id: true, operator: true, operatorUserId: true, createdAt: true, originalCommunication: true } });
      assert.deepEqual(after, original);
    }
    const after = await db.customer.findUniqueOrThrow({ where: { id: f.customerId } });
    assert.equal(after.ownerUserId, before.ownerUserId); assert.equal(after.stage, before.stage); assert.equal(after.source, before.source);
    fs.writeFileSync(`${out}-browser.json`, JSON.stringify({ at: new Date().toISOString(), base, next: require('next/package.json').version, database: 'independent-local-only', results, sdkFailureManualWrite: 'PASS_LOCAL_SIMULATION', staleDisabledMemberWrite: 'DENIED_401', historicalFactsAndOwnerPreserved: 'PASS', crossEnterpriseReadWrite: 'DENIED_404', realWecom: 'NOT_VERIFIED', production: 'NOT_DEPLOYED' }, null, 2));
    console.log('WECOM_ENTRY_BROWSER_PASS local production pages; real WeCom remains unverified');
  } catch (error) {
    const page = browser.contexts().flatMap(c => c.pages()).find(p => new URL(p.url()).pathname.startsWith('/wecom-sidebar/'));
    if (page) { await page.screenshot({ path: `${out}-debug.png`, fullPage: true }); console.error((await page.locator('body').innerText()).slice(0, 2500)); }
    throw error;
  } finally { await browser.close(); await db.$disconnect(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
