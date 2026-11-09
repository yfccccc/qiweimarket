const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const XLSX = require('xlsx');
const base = 'http://127.0.0.1:3217';
const f = JSON.parse(fs.readFileSync('.local-customer-test/fixture.json', 'utf8'));
const evidence = path.resolve('docs/acceptance/2026-11-09-customer-operations');
const results = [], errors = [];
async function check(name, fn) { await fn(); results.push({ name, result: 'PASS' }); console.log('PASS ' + name); }
async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const contexts = [];
  try {
    async function login(user) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 960 } }); contexts.push(context);
      const response = await context.request.post(base + '/api/auth/login', { data: { email: user.email, password: f.password } });
      assert.equal(response.status(), 200); return context;
    }
    const admin = await login(f.admin), sales = await login(f.wang), li = await login(f.li), outsider = await login(f.outsider);
    const page = await admin.newPage(); page.setDefaultTimeout(60000); page.on('pageerror', error => errors.push(error.message));
    const loaded = () => page.getByText(/数据截至/).waitFor();
    await check('Real administrator login, 106 due customers, clickable metrics and complete pagination', async () => {
      await page.goto(base + '/admin', { timeout: 120000 }); await loaded();
      await page.getByRole('button', { name: /今日应跟进/ }).click(); await loaded();
      await page.getByText('共 106 条', { exact: false }).waitFor();
      await page.getByRole('button', { name: '下一页', exact: true }).click(); await loaded();
      assert.match(await page.locator('body').innerText(), /第 2 \/ 11 页/);
      await page.getByRole('button', { name: '全部客户', exact: true }).click(); await loaded();
      await page.getByRole('button', { name: '王悦', exact: true }).click(); await loaded();
      assert.equal(new URL(page.url()).searchParams.get('owner'), f.wang.id);
      assert.equal(await page.getByRole('link', { name: f.overdue.name, exact: true }).count(), 0);
    });
    await check('390px mobile and 1280px desktop dashboard, team and query layouts', async () => {
      await page.locator('summary').filter({ hasText: '筛选客户' }).click();
      await page.getByRole('button', { name: '重置', exact: true }).click(); await loaded();
      await page.locator('summary').filter({ hasText: '筛选客户' }).click();
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 960 }); await page.evaluate(() => scrollTo(0,0));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no page horizontal overflow');
        await page.screenshot({ path: path.join(evidence, `dashboard-${width}.png`), fullPage: false });
        await page.getByRole('heading', { name: '团队经营情况', exact: true }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(evidence, `team-${width}.png`) });
        await page.evaluate(() => scrollTo(0, 0));
      }
    });
    await check('Enterprise record search, page two and all-filtered XLSX download', async () => {
      await page.goto(base + '/admin/followup-records');
      await page.locator('summary').filter({ hasText: '筛选日期' }).click();
      await page.getByLabel('客户名称', { exact: true }).fill('明诚');
      await page.getByRole('button', { name: '查询记录', exact: true }).click();
      await page.getByText(/共 25 条/).first().waitFor();
      await page.getByRole('button', { name: '下一页', exact: true }).first().click();
      await page.getByText(/第 2 \/ 3 页/).first().waitFor();
      const download = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 Excel', exact: true }).click();
      const file = path.join(evidence, 'browser-enterprise-synthetic.xlsx'); await (await download).saveAs(file);
      assert.equal(XLSX.utils.sheet_to_json(XLSX.readFile(file).Sheets['正式跟进记录']).length, 25);
      for (const width of [390, 1280]) { await page.setViewportSize({ width, height: 960 }); await page.evaluate(() => scrollTo(0,0)); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await page.screenshot({ path: path.join(evidence, `records-${width}.png`) }); }
    });
    await check('Anonymous, other enterprise, unowned sales export and platform scope HTTP boundaries', async () => {
      const guest = await browser.newContext(); contexts.push(guest);
      assert.equal((await guest.request.get(base + '/api/admin/customer-dashboard')).status(), 401);
      assert.equal((await sales.request.get(base + '/api/admin/followup-records/export')).status(), 403);
      assert.equal((await outsider.request.get(base + `/api/customers/${f.due.id}/followups/export`)).status(), 404);
      assert.equal((await li.request.get(base + `/api/customers/${f.due.id}/followups/export`)).status(), 404);
      const forged = await (await sales.request.get(base + `/api/sales/customer-dashboard?owner=${f.li.id}&enterpriseId=foreign&status=all`)).json(); assert.equal(forged.total, 0);
      const platform = await login(f.platform);
      assert.equal((await platform.request.get(base + '/api/admin/followup-records')).status(), 401);
      assert.equal((await platform.request.post(base + '/api/platform/impersonation', { data: { enterpriseId: f.enterprise.id } })).status(), 200);
      assert.equal((await platform.request.get(base + '/api/admin/customer-dashboard')).status(), 200);
      assert.equal((await platform.request.get(base + `/api/customers/${f.due.id}/followups/export`)).status(), 200);
      assert.equal((await platform.request.post(base + '/api/platform/impersonation/exit')).status(), 200);
      assert.equal((await platform.request.get(base + '/api/admin/followup-records/export')).status(), 401);
    });
    await check('Sales saves a formal followup through existing React form; dashboard and exported history update', async () => {
      const before = await (await admin.request.get(base + '/api/admin/customer-dashboard')).json();
      const employee = await li.newPage(); employee.setDefaultTimeout(60000); employee.on('pageerror', error => errors.push(error.message));
      await employee.goto(base + `/wecom-sidebar/customer-sandbox?customerId=${f.overdue.id}&context=manual`, { timeout: 120000 });
      await employee.getByRole('navigation', { name: '销售功能' }).getByRole('button', { name: /跟进记录/ }).click();
      await employee.getByLabel(/输入或粘贴本次沟通内容|已发生的沟通内容/).fill('合成验收：已电话联系客户，客户确认收到样品。');
      await employee.getByRole('button', { name: '直接人工记录', exact: true }).click();
      await employee.getByLabel('本次实际结果', { exact: true }).fill('客户确认收到样品，约定后续验收');
      await employee.getByLabel(/下一步动作/).last().fill('两天后确认验收结果');
      const due = new Date(Date.now() + 2 * 86400000 + 8 * 3600000).toISOString().slice(0,10) + 'T10:00';
      await employee.getByLabel(/下次跟进时间/).last().fill(due);
      await employee.getByRole('button', { name: '保存跟进记录', exact: true }).click();
      await employee.getByText(/跟进记录已/).waitFor();
      const after = await (await admin.request.get(base + '/api/admin/customer-dashboard')).json();
      assert.equal(after.metrics.overdue, before.metrics.overdue - 1); assert.equal(after.metrics.completed, before.metrics.completed + 1);
      const download = employee.waitForEvent('download'); await employee.getByRole('button', { name: '导出 Excel', exact: true }).click();
      const file = path.join(evidence, 'browser-single-customer-synthetic.xlsx'); await (await download).saveAs(file);
      const rows = XLSX.utils.sheet_to_json(XLSX.readFile(file).Sheets['正式跟进记录']);
      assert.equal(rows.length, 1); assert.equal(rows[0]['跟进人员'], f.li.name); assert.equal(rows[0]['实际结果'], '客户确认收到样品，约定后续验收');
      await employee.setViewportSize({ width: 390, height: 960 });
      await employee.getByRole('region', { name: '正式沟通历史' }).scrollIntoViewIfNeeded();
      await employee.screenshot({ path: path.join(evidence, 'customer-history-390.png') });
      await employee.goto(base + '/'); await employee.getByRole('heading', { name: '我的客户待办', exact: true }).waitFor();
      await employee.getByText(/数据截至/).waitFor(); await employee.screenshot({ path: path.join(evidence, 'sales-390.png') });
    });
    await check('Empty enterprise and keyboard access', async () => {
      const empty = await login(f.emptyAdmin); const emptyPage = await empty.newPage();
      await emptyPage.goto(base + '/admin'); await emptyPage.getByText(/当前条件下没有客户/).waitFor();
      await emptyPage.screenshot({ path: path.join(evidence, 'empty-1280.png') });
      await page.goto(base + '/admin'); await loaded();
      const metric = page.getByRole('button', { name: /未分配负责人/ }); await metric.focus(); await page.keyboard.press('Enter'); await loaded(); assert.equal(await metric.getAttribute('aria-pressed'), 'true');
    });
    assert.deepEqual(errors, [], 'no React/browser page errors');
    // Reuse authenticated local state for the owner preview, never commit it.
    await admin.storageState({ path: '.local-customer-test/admin-browser-state.json' });
    fs.writeFileSync(path.join(evidence, 'browser-results.json'), JSON.stringify({ mode: 'REAL_NEXT_REACT_SYNTHETIC_DATABASE', realBusinessAcceptance: false, results, pageErrors: errors }, null, 2));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
