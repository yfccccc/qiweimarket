// Local synthetic PostgreSQL only. No provider, AI or production connection.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const XLSX = require('xlsx');
const { PrismaClient } = require('@prisma/client');
const url = new URL(process.env.DATABASE_URL || '');
assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.port, '55449'); assert.equal(url.pathname, '/customer_operations_v1');
const db = new PrismaClient();
const { loadTypescriptModule } = require('./typescript-module-loader');
const load = file => loadTypescriptModule(path.resolve(file), { '@/lib/prisma': { prisma: db } });
const contract = load('lib/customer-report-contract.ts'), dashboard = load('lib/customer-dashboard.ts'), reports = load('lib/followup-report.ts'), excel = load('lib/followup-export.ts');
const evidence = path.resolve(process.env.CI === 'true' ? 'acceptance-artifacts/customer-operations' : 'docs/acceptance/2026-11-09-customer-operations');
const results = [];
async function check(name, fn) { await fn(); results.push({ name, result: 'PASS' }); console.log('PASS ' + name); }
async function main() {
  fs.mkdirSync(evidence, { recursive: true });
  const now = new Date(), { start, end } = contract.shanghaiDay(now), DAY = 86400000;
  const run = randomUUID();
  const enterprise = await db.enterprise.create({ data: { name: '合成验收 · 客户经营示范企业' } });
  const foreign = await db.enterprise.create({ data: { name: '合成验收 · 另一企业' } });
  const empty = await db.enterprise.create({ data: { name: '合成验收 · 空企业' } });
  const pack = await db.businessPack.create({ data: { id: 'report-' + run, enterpriseId: enterprise.id, name: '合成客户经营', enabled: true } });
  const foreignPack = await db.businessPack.create({ data: { id: 'foreign-' + run, enterpriseId: foreign.id, name: '隔离数据', enabled: true } });
  const password = randomUUID() + '-Local!';
  const passwordHash = await load('lib/auth/production-credentials.ts').hashUserPassword(password);
  async function member(name, role, enterpriseId = enterprise.id) {
    const email = `${randomUUID()}@example.invalid`;
    const identity = await db.unifiedUser.create({ data: { email, name, passwordHash } });
    return db.user.create({ data: { enterpriseId, identityId: identity.id, email, name, role, passwordHash } });
  }
  const admin = await member('合成管理员', 'admin'), wang = await member('王悦', 'sales'), li = await member('李宁', 'sales'), outsider = await member('隔离成员', 'sales', foreign.id), emptyAdmin = await member('空企业管理员', 'admin', empty.id);
  const platformIdentity = await db.unifiedUser.create({ data: { email: `${run}-platform@example.invalid`, name: '合成平台管理员', passwordHash } });
  const platform = await db.platformAdmin.create({ data: { name: platformIdentity.name, email: platformIdentity.email, passwordHash, identityId: platformIdentity.id } });
  const stage = await db.stageOption.create({ data: { enterpriseId: enterprise.id, label: '样品确认', value: 'sample', sortOrder: 0 } });
  const base = { enterpriseId: enterprise.id, businessPackId: pack.id, ownerUserId: wang.id, stage: 'sample', currentStageId: stage.id, contact: '合成联系人', coreNeed: '', obstacle: '', stakeholderRead: '', lastCommunication: '', risk: '', opportunity: '', nextAction: '联系客户确认样品验收结果' };
  const customer = (name, extra = {}) => db.customer.create({ data: { ...base, name, ...extra } });
  const due = await customer('明诚家居 · 今日回访', { nextFollowUpAt: start });
  const overdue = await customer('远山设计 · 逾期三天', { nextFollowUpAt: new Date(+start - 3 * DAY), ownerUserId: li.id });
  const tomorrow = await customer('朗润工程 · 明日计划', { nextFollowUpAt: end });
  const never = await customer('新客 · 等待首次沟通', { lastFollowUpAt: now });
  const stale = await customer('青禾家具 · 超过7天', { nextFollowUpAt: end });
  const boundary = await customer('七天边界', { nextFollowUpAt: end });
  const unassigned = await customer('未分配 · 待安排负责人', { ownerUserId: null });
  const other = await customer('隔离企业客户', { enterpriseId: foreign.id, businessPackId: foreignPack.id, ownerUserId: outsider.id, currentStageId: null });
  const fixtureCustomer = await customer('应排除的测试数据', { source: 'internal_acceptance:fixture', nextFollowUpAt: start });
  await db.customer.createMany({ data: Array.from({ length: 105 }, (_, index) => ({ ...base, name: `完整名单 ${String(index).padStart(3, '0')}`, nextFollowUpAt: start })) });
  const record = (c, extra = {}) => db.battleRecord.create({ data: { customerId: c.id, businessPackId: c.businessPackId, operator: wang.name, operatorUserId: wang.id, originalCommunication: '客户原话：样品已收到，等待确认。\n保留换行与特殊字符 & < > 😀', analysisJson: JSON.stringify({ organizedFollowup: { summary: '已收样品', result: '等待验收', pendingFacts: '采购数量尚待确认' } }), finalReply: '保存的建议，未证实已发送', arsenalIdsJson: '[]', actionTaken: '电话回访', nextAction: '确认样品验收', createdAt: new Date(+now - 1000), ...extra } });
  await record(stale, { createdAt: new Date(+now - 7 * DAY - 1) });
  await record(boundary, { createdAt: new Date(+now - 7 * DAY) });
  await record(tomorrow, { createdAt: new Date(+start - 1) });
  await record(other, { operatorUserId: outsider.id });
  await record(fixtureCustomer);
  const weapon = await db.arsenalItem.create({ data: { enterpriseId: enterprise.id, businessPackId: pack.id, title: '样品验收资料', category: '案例', description: '', script: '' } });
  for (let i = 0; i < 25; i++) await record(due, { originalCommunication: i === 0 ? '=HYPERLINK("https://example.invalid","不执行")\n中文😀' : `完整分页记录 ${i}`, createdAt: new Date(+start + i), arsenalIdsJson: JSON.stringify([weapon.id]), ...(i === 1 ? { analysisJson: 'legacy invalid json', operator: li.name, operatorUserId: li.id } : {}) });
  await record(never, { actionTaken: '已生成建议' });
  await record(never, { actionTaken: '已复制回复|analysis-session:synthetic' });
  await record(never, { actionTaken: '' });
  await record(never, { analysisJson: '{"synthetic": true}' });
  await db.salesFollowupDraft.create({ data: { enterpriseId: enterprise.id, businessPackId: pack.id, customerId: never.id, userId: wang.id, sourceHash: run, sourceText: 'AI建议，尚未执行', fieldsJson: '{}', status: 'pending' } });
  const pendingRecord = await record(never);
  await assert.rejects(db.salesFollowupDraft.create({ data: { enterpriseId: enterprise.id, businessPackId: pack.id, customerId: never.id, userId: wang.id, sourceHash: run + '-invalid', sourceText: '未确认', fieldsJson: '{}', status: 'pending', recordId: pendingRecord.id } }), /resolution_check/);
  await db.battleRecord.delete({ where: { id: pendingRecord.id } });
  const actor = member => ({ enterpriseId: member.enterpriseId, userId: member.id, userName: member.name, role: member.role, identityId: member.identityId });
  const filters = values => contract.reportFilters(new URLSearchParams(values));
  await check('Beijing midnight, inclusive date end, leap date and reversed ranges', () => {
    assert.equal(contract.shanghaiDay(new Date('2026-11-08T16:00:00Z')).start.toISOString(), '2026-11-08T16:00:00.000Z');
    assert.equal(contract.shanghaiDay(new Date('2026-11-08T15:59:59Z')).start.toISOString(), '2026-11-07T16:00:00.000Z');
    assert.equal(contract.dateRange('2026-11-09', '2026-11-09').lt.toISOString(), '2026-11-09T16:00:00.000Z');
    assert.throws(() => filters({ from: '2026-02-30' })); assert.throws(() => filters({ from: '2026-11-10', to: '2026-11-09' }));
  });
  await check('Full enterprise aggregation above 100, distinct customers and seven official metrics', async () => {
    const data = await dashboard.readCustomerDashboard(actor(admin), filters({ status: 'all' }), now);
    assert.equal(data.total, 112); assert.equal(data.customers.length, 10);
    assert.deepEqual(data.metrics, { due: 106, overdue: 1, completed: 1, never: 108, stale: 1, unplanned: 2, unassigned: 1 });
    assert.equal(data.customers[0].id, unassigned.id);
    assert.equal(data.customers[1].id, overdue.id, 'overdue precedes due regardless of owner');
    assert.equal(data.team.find(member => member.id === li.id).completed, 1, 'actual executor counted independently from owner');
    assert.equal(data.team.find(member => member.id === wang.id).completed, 1, 'multiple records count one customer');
    const overdueData = await dashboard.readCustomerDashboard(actor(admin), filters({ status: 'overdue' }), now);
    assert.equal(overdueData.customers[0].overdueDays, 3);
    const ids = new Set(); for (let page = 1; page <= Math.ceil(data.metrics.due / contract.REPORT_PAGE_SIZE); page++) { const part = await dashboard.readCustomerDashboard(actor(admin), filters({ status: 'due', page: String(page) }), now); part.customers.forEach(c => ids.add(c.id)); }
    assert.equal(ids.size, 106);
  });
  await check('Owner, stage, name and date filtering; other tenant and other employee denied', async () => {
    const data = await dashboard.readCustomerDashboard(actor(wang), filters({ status: 'all', owner: li.id }), now); assert.equal(data.total, 0); assert.equal(data.team.length, 0);
    assert.equal((await dashboard.readCustomerDashboard(actor(admin), filters({ q: '明诚', stage: stage.id, owner: wang.id, from: contract.beijingTime(now).slice(0,10), to: contract.beijingTime(now).slice(0,10) }), now)).total, 1);
    await assert.rejects(reports.readFollowupReport(actor(outsider), filters({}), due.id, true), error => error.status === 404);
    await assert.rejects(reports.readFollowupReport(actor(li), filters({}), due.id, true), error => error.status === 404);
    assert.equal((await reports.readFollowupReport(actor(li), filters({}), due.id)).total, 25, 'existing same-enterprise shared history preserved');
  });
  await check('Empty enterprise, empty history, draft/proposal/synthetic exclusion and legacy blank fields', async () => {
    const data = await dashboard.readCustomerDashboard(actor(emptyAdmin), filters({}), now); assert.equal(data.total, 0); assert.ok(Object.values(data.metrics).every(v => v === 0));
    assert.equal((await reports.readFollowupReport(actor(wang), filters({}), never.id, true)).total, 0);
    assert.equal(reports.parseRecordDetails('null', 'null').summary, '');
    assert.equal(reports.parseRecordDetails('{bad', '[]').result, '');
  });
  await check('Single-customer export contains all 25 records, formula safety, UTF8 and material titles', async () => {
    const page = await reports.readFollowupReport(actor(admin), filters({ page: '3' }), due.id); assert.equal(page.records.length, 5);
    const response = await excel.exportFollowupResponse(actor(wang), filters({ page: '2' }), due.id);
    const buffer = Buffer.from(await response.arrayBuffer()); fs.writeFileSync(path.join(evidence, 'single-customer-synthetic.xlsx'), buffer);
    const workbook = XLSX.read(buffer, { type: 'buffer' }), sheet = workbook.Sheets['正式跟进记录'];
    const rows = XLSX.utils.sheet_to_json(sheet); assert.equal(rows.length, 25);
    assert.ok(rows.some(row => row['沟通原文'].startsWith("'=HYPERLINK")));
    assert.ok(rows.some(row => row['沟通原文'].includes('😀'))); assert.ok(rows.every(row => row['使用资料'] === weapon.title));
    assert.ok(Object.values(sheet).every(cell => !cell?.f)); assert.match(response.headers.get('content-disposition'), /\.xlsx/);
    assert.equal(await db.accountAuditEvent.count({ where: { enterpriseId: enterprise.id, action: 'FOLLOWUP_RECORDS_EXPORTED' } }), 1);
    const enterpriseResponse = await excel.exportFollowupResponse(actor(admin), filters({ q: '明诚', operator: wang.name, owner: wang.id, stage: stage.id }));
    fs.writeFileSync(path.join(evidence, 'enterprise-filtered-synthetic.xlsx'), Buffer.from(await enterpriseResponse.arrayBuffer()));
  });
  await check('Export caps are explicit, not silent truncation; empty workbook is valid', async () => {
    const seed = (await reports.readFollowupReport(actor(admin), filters({}), due.id)).records[0];
    assert.throws(() => excel.buildFollowupWorkbook(Array(5001).fill(seed)), error => error.code === 'EXPORT_LIMIT');
    assert.throws(() => excel.safeExcelText('x'.repeat(32767)), error => error.code === 'EXPORT_CELL_LIMIT');
    for (const s of ['=1+1', '+CMD', '-1', '@SUM(A1)', '\t=1+1']) assert.ok(excel.safeExcelText(s).startsWith("'"));
    assert.equal(XLSX.utils.sheet_to_json(XLSX.read(excel.buildFollowupWorkbook([]), { type: 'buffer' }).Sheets['正式跟进记录']).length, 0);
  });
  await check('Actual manual followup transaction updates dashboard, plan and history together', async () => {
    const before = await dashboard.readCustomerDashboard(actor(admin), filters({}));
    await load('lib/customer-operations.ts').createManualFollowup(actor(wang), never.id, { content: '合成客户已确认收到样品', summary: '收到样品', result: '确认收到', actionTaken: '电话回访', customerConcern: '', planMode: 'update', nextAction: '三天后确认验收', followUpAt: new Date(+start + 3 * DAY).toISOString(), currentStageId: stage.id, pendingFacts: '', organizedDraftMode: 'manual', arsenalIds: [] });
    const after = await dashboard.readCustomerDashboard(actor(admin), filters({}));
    assert.equal(after.metrics.completed, before.metrics.completed + 1); assert.equal(after.metrics.never, before.metrics.never - 1); assert.equal(after.metrics.unplanned, before.metrics.unplanned - 1);
    assert.equal((await reports.readFollowupReport(actor(wang), filters({}), never.id, true)).total, 1);
  });
  fs.mkdirSync('.local-customer-test', { recursive: true });
  fs.writeFileSync('.local-customer-test/fixture.json', JSON.stringify({ enterprise, admin, wang, li, outsider, emptyAdmin, platform, password, due, overdue, never, unassigned, stage }, null, 2));
  fs.writeFileSync(path.join(evidence, 'database-results.json'), JSON.stringify({ mode: 'ISOLATED_SYNTHETIC_POSTGRESQL', realBusinessAcceptance: false, results }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
