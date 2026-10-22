const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const { randomUUID } = require('node:crypto');
const url = new URL(process.env.DATABASE_URL || '');
assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.port, '55447'); assert.equal(url.pathname, '/customer_handover_test');
const f = JSON.parse(fs.readFileSync('.local-customer-test/fixture.json', 'utf8'));
const db = new PrismaClient(), base = 'http://127.0.0.1:3214';
async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const contexts = [];
  try {
    async function login(user) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); contexts.push(context);
      const response = await context.request.post(`${base}/api/auth/login`, { data: { email: user.email, password: f.password } });
      assert.equal(response.status(), 200, 'real password login'); return context;
    }
    const admin = await login(f.admin), wang = await login(f.wang), li = await login(f.li), foreign = await login(f.outsider);
    const customerPath = `/wecom-sidebar/customer-sandbox?customerId=${f.customerId}&context=manual`;
    const page = await admin.newPage(); await page.goto(base + customerPath);
    await page.getByText('当前负责人：小李', { exact: false }).waitFor();
    await page.getByText('分配 / 调整负责人', { exact: true }).click();
    await page.getByLabel('新负责人', { exact: true }).selectOption(f.wang.id);
    await page.getByLabel('交接说明（可选）').fill('页面验证：交给小王继续回访');
    await page.getByRole('button', { name: '确认分配', exact: true }).click();
    await page.getByText('当前负责人：小王', { exact: false }).waitFor();
    await page.getByText('分配 / 调整负责人', { exact: true }).click();
    await page.getByLabel('新负责人', { exact: true }).selectOption(f.li.id);
    await page.getByLabel('交接说明（可选）').fill('页面验证：小李接续');
    await page.getByRole('button', { name: '确认分配', exact: true }).click();
    await page.getByText('当前负责人：小李', { exact: false }).waitFor();
    await page.screenshot({ path: 'docs/acceptance/2026-10-22-customer-handover-desktop.png', fullPage: true });
    const liPage = await li.newPage(); await liPage.goto(`${base}/wecom-sidebar/action-log?customerId=${f.customerId}&context=manual`);
    const content = `页面手工记录 ${randomUUID()}\n客户原文：样品验收完成，等待报价。`;
    await liPage.getByLabel('已发生的沟通内容', { exact: true }).fill(content);
    await liPage.getByRole('button', { name: '直接人工记录', exact: true }).click();
    await liPage.getByLabel('本次实际结果', { exact: true }).fill('客户确认样品通过，尚未报价');
    await liPage.getByLabel('下一步动作', { exact: true }).fill('小李准备报价，等待客户确认');
    await liPage.getByRole('button', { name: '保存跟进记录', exact: true }).click();
    await liPage.getByText('跟进记录已保存，客户下一步已同步更新。', { exact: true }).waitFor();
    await liPage.reload(); await liPage.getByText(content, { exact: true }).waitFor();
    const newLogin = await login(f.li), fresh = await newLogin.newPage();
    await fresh.goto(`${base}/wecom-sidebar/action-log?customerId=${f.customerId}&context=manual`); await fresh.getByText(content, { exact: true }).waitFor();
    const records = await db.battleRecord.findMany({ where: { customerId: f.customerId }, orderBy: { createdAt: 'asc' } });
    assert.equal(records[0].operator, '小王'); assert.equal(records.at(-1).operator, '小李'); assert.equal(records.filter(r => r.originalCommunication === content).length, 1);
    const denied = await wang.request.post(`${base}/api/customers/${f.customerId}/assignment`, { data: { ownerUserId: f.wang.id, expectedVersion: 3, requestId: randomUUID() } }); assert.equal(denied.status(), 403);
    for (const path of [`/api/customers/${f.customerId}`, `/api/customers/${f.customerId}/followups`, `/api/customers/${f.customerId}/assignment`]) assert.equal((await foreign.request.get(base + path)).status(), 404);
    await db.user.update({ where: { id: f.wang.id }, data: { enabled: false } });
    const stale = await wang.request.post(`${base}/api/customers/${f.customerId}/followups`, { data: { content: '旧页面不得保存' } }); assert.equal(stale.status(), 401);
    await db.user.update({ where: { id: f.wang.id }, data: { enabled: true } });
    const mineLi = await (await li.request.get(base + '/api/customers?scope=mine')).json();
    const mineWang = await (await wang.request.get(base + '/api/customers?scope=mine')).json();
    assert.ok(mineLi.customers.some(c => c.id === f.customerId)); assert.ok(!mineWang.customers.some(c => c.id === f.customerId));
    const liDrafts = await (await li.request.get(`${base}/api/sales/followups?customerId=${f.customerId}`)).json();
    const wangDrafts = await (await wang.request.get(`${base}/api/sales/followups?customerId=${f.customerId}`)).json();
    assert.equal(liDrafts.pending.length, 0); assert.equal(wangDrafts.pending.length, 1);
    assert.equal((await foreign.request.post(`${base}/api/customers/${f.customerId}/advice`, { data: {} })).status(), 404);
    const suggestion = await db.battleRecord.create({ data: { customerId: f.customerId, businessPackId: records[0].businessPackId, operator: '小王', originalCommunication: '尚未确认的建议不属于正式历史', analysisJson: '{}', finalReply: '', arsenalIdsJson: '[]', actionTaken: '已复制回复|analysis-session:local-synthetic', nextAction: '' } });
    const history = await (await li.request.get(`${base}/api/customers/${f.customerId}/followups`)).json();
    assert.ok(!history.records.some(record => record.id === suggestion.id));
    const profile = await (await li.request.get(`${base}/api/customers/${f.customerId}`)).json();
    assert.notEqual(profile.latestExecution.id, suggestion.id);
    // More than one page proves the history is not a truncated recent-only list.
    await db.battleRecord.deleteMany({ where: { customerId: f.customerId, originalCommunication: { startsWith: '分页验收历史 ' }, actionTaken: '历史实际沟通' } });
    await db.battleRecord.createMany({ data: Array.from({ length: 22 }, (_, i) => ({ customerId: f.customerId, businessPackId: records[0].businessPackId, operator: '小王', operatorUserId: f.wang.id, originalCommunication: `分页验收历史 ${i}`, analysisJson: '{}', finalReply: '', arsenalIdsJson: '[]', actionTaken: '历史实际沟通', nextAction: '', createdAt: new Date(2026, 8, i + 1) })) });
    await fresh.reload(); await fresh.getByRole('button', { name: '下一页', exact: true }).click(); await fresh.getByText(/第 2 \/ 2 页/).waitFor();
    await fresh.getByLabel('查询原文、记录人或动作').fill('分页验收历史 21'); await fresh.getByRole('button', { name: '查询记录', exact: true }).click(); await fresh.getByText('共 1 条', { exact: false }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); await page.getByText('当前负责人：小李', { exact: false }).waitFor();
    for (const user of [f.wang, f.li]) {
      await page.getByText('分配 / 调整负责人', { exact: true }).click();
      await page.getByLabel('新负责人', { exact: true }).selectOption(user.id);
      await page.getByRole('button', { name: '确认分配', exact: true }).click();
      await page.getByText(`当前负责人：${user.name}`, { exact: false }).waitFor();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: 'docs/acceptance/2026-10-22-customer-handover-mobile.png', fullPage: true });
    fs.writeFileSync('docs/acceptance/2026-10-22-customer-handover-browser.json', JSON.stringify({ status: 'PASS', scenarios: ['real password login', 'admin UI handover and return', 'manual input and multiline persistence', 'refresh and separate login persistence', 'historical author and new author', 'ordinary member cannot assign', 'cross-enterprise API and AI context denial', 'disabled member stale submission rejected', 'my customers follows owner', 'private pending draft not shared', 'AI suggestion excluded from history and latest execution', 'history second page and search', '390px handover and no horizontal overflow'], realWecomCalls: 0 }, null, 2));
    console.log('CUSTOMER_HANDOVER_BROWSER_PASS');
  } finally { for (const context of contexts) await context.close(); await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
