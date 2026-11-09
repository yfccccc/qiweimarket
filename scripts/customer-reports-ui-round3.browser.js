// Focused round-three UI acceptance: existing 3217 synthetic preview only, no seed or writes to business data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const XLSX = require('xlsx');
const { PrismaClient } = require('@prisma/client');
const base = 'http://127.0.0.1:3217';
const evidence = path.resolve('docs/acceptance/2026-11-09-customer-operations/ui-round3');
const fixture = JSON.parse(fs.readFileSync('.local-customer-test/fixture.json', 'utf8'));
const db = new PrismaClient({ datasourceUrl: 'postgresql://postgres@127.0.0.1:55449/customer_operations_v1' });
const previous = process.argv.includes('--resume') ? JSON.parse(fs.readFileSync(path.join(evidence,'results.json'),'utf8')) : {};
const results = previous.results || [], errors = [], layouts = previous.layouts || [];
async function snapshot() {
  const customers = await db.customer.findMany({ orderBy: { id: 'asc' } });
  const records = await db.battleRecord.findMany({ orderBy: { id: 'asc' } });
  return { customers: customers.length, records: records.length, sha256: crypto.createHash('sha256').update(JSON.stringify({ customers, records })).digest('hex') };
}
async function check(name, fn) { if (results.some(result => result.name === name && result.result === 'PASS')) { console.log('REUSE ' + name); return; } await fn(); results.push({ name, result: 'PASS' }); console.log('PASS ' + name); }
async function main() {
  fs.mkdirSync(evidence, { recursive: true });
  const before = await snapshot();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  page.on('pageerror', error => errors.push(error.message));
  const json = async url => { const response = await context.request.get(base + url); assert.equal(response.status(), 200); return response.json(); };
  const loaded = () => page.getByText(/数据截至/).waitFor();
  const pagination = (total, number = 1) => page.getByText(`共 ${total} 条 · 第 ${number} / ${Math.max(1, Math.ceil(total / 10))} 页`, { exact: true });
  const customerRows = () => page.locator('section[aria-label="驾驶舱"] details').filter({ has: page.locator('summary a[href*="customer-sandbox"]') });
  const recordRows = () => page.locator('section[aria-label="企业正式跟进记录"] details').filter({ has: page.locator('summary a[href*="customer-sandbox"]') });
  async function setRecordFilters(open) { const summary = page.locator('summary').filter({hasText:'筛选记录'}); if ((await summary.locator('..').getAttribute('open') !== null) !== open) await summary.click(); }
  async function firstScreen(kind, width, height) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    const row = (kind === 'dashboard' ? customerRows() : recordRows()).first();
    const box = await row.boundingBox();
    const paging = await page.getByText(/共 \d+ 条 · 第/).boundingBox();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `${kind} ${width}: no horizontal page overflow`);
    assert.ok(box && box.y < height - 50, `${kind} ${width}: first row starts in first viewport (${box?.y})`);
    assert.ok(paging && paging.y + paging.height <= box.y + 1, 'pagination above first row');
    if (kind === 'dashboard') {
      const core = page.getByRole('group',{name:'核心经营指标',exact:true});
      const risk = page.getByRole('group',{name:'经营风险指标',exact:true});
      assert.equal(await core.getByRole('button').count(),3); assert.equal(await risk.getByRole('button').count(),4);
      for(const group of [core,risk]) for(const button of await group.getByRole('button').all()) {
        const fact=await button.evaluate(el=>{const t=el.querySelector('span'),s=getComputedStyle(t),r=t.getBoundingClientRect(),b=el.getBoundingClientRect(); return {lines:r.height/parseFloat(s.lineHeight),textOverflow:t.scrollWidth>t.clientWidth+1,height:b.height,left:b.x,right:b.right};});
        assert.ok(fact.lines<=2.1&&!fact.textOverflow,JSON.stringify(fact)); assert.ok(fact.height >= (width<=700?44:40)); assert.ok(fact.left>=0&&fact.right<=width);
      }
      if(width<=700){const c=await core.getByRole('button').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().y));const r=await risk.getByRole('button').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().y));assert.equal(new Set(c).size,1);assert.equal(new Set(r).size,2);}
    } else {
      const box=await page.getByRole('button',{name:'导出 Excel',exact:true}).boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width&&box.height>=(width<=700?44:40));
      assert.equal(await page.getByRole('link',{name:'返回驾驶舱',exact:true}).isVisible(),true);
    }
    layouts.push({ kind, width, height, firstRowY: box.y, firstRowHeight: box.height, paginationY: paging.y, overflow });
    await page.screenshot({ path: path.join(evidence, `${kind}-${width}.png`) });
  }
  try {
    const mode = await json('/api/auth/test-session'); assert.equal(mode.mode, 'test');
    assert.equal((await context.request.post(base + '/api/auth/test-session', { data: { identity: 'test-admin' } })).status(), 200);
    const metrics = (await json('/api/admin/customer-dashboard?status=all')).metrics;
    await check('1440/1280/390/320 first screens: complete metrics and top pagination', async () => {
      await page.goto(base + '/admin', { waitUntil: 'domcontentloaded' }); await loaded();
      await page.getByRole('heading', { name: '驾驶舱', exact: true }).waitFor();
      assert.equal(await page.getByRole('link', { name: '客户经营驾驶舱', exact: true }).count(), 0);
      assert.equal(await customerRows().count(), 10);
      for (const [width, height] of [[1440,900],[1280,900],[390,844],[320,740]]) await firstScreen('dashboard',width,height);
    });
    for (const [width, height] of [[1440,900],[390,844]]) {
      await page.setViewportSize({width,height});
      await check(`${width}px: seven metric drilldowns, full-list paging and keyboard disclosure`, async () => {
        await page.goto(base + '/admin'); await loaded();
        const labels = [['due','今日应跟进'],['overdue','已逾期'],['completed','今日已正式跟进'],['never','从未正式跟进'],['stale','超过7天未正式跟进'],['unplanned','未安排下次跟进'],['unassigned','未分配负责人']];
        for (const [key,label] of labels) {
          await page.getByRole('button',{name:new RegExp('^'+label+' ')}).click();
          await pagination(metrics[key]).waitFor();
          assert.equal(new URL(page.url()).searchParams.get('status'), key);
        }
        await page.getByRole('button',{name:'全部客户',exact:true}).click(); await pagination(112).waitFor();
        const first = await customerRows().first().locator('summary a').getAttribute('href');
        await page.getByRole('button',{name:'下一页',exact:true}).click(); await pagination(112,2).waitFor();
        assert.notEqual(await customerRows().first().locator('summary a').getAttribute('href'),first);
        await page.getByRole('button',{name:'上一页',exact:true}).click(); await pagination(112).waitFor();
        const row = customerRows().first(); assert.equal(await row.getAttribute('open'),null);
        await row.locator('summary').focus(); await page.keyboard.press('Enter'); assert.notEqual(await row.getAttribute('open'),null);
        await row.getByText('最近正式跟进',{exact:true}).waitFor();
        await row.getByRole('link',{name:'打开客户档案与跟进 →',exact:true}).waitFor();
        await page.screenshot({path:path.join(evidence,`customer-expanded-${width}.png`)});
        await row.locator('summary').focus(); await page.keyboard.press('Enter'); assert.equal(await row.getAttribute('open'),null);
      });
      await check(`${width}px: combined customer filters, empty state, team anchor and owner drilldown`, async () => {
        await page.goto(base + '/admin?status=all'); await loaded();
        await page.locator('summary').filter({hasText:'筛选客户'}).click();
        await page.getByLabel('客户名称',{exact:true}).fill('明诚');
        await page.locator('select[name=owner]').selectOption(fixture.wang.id);
        await page.locator('select[name=stage]').selectOption(fixture.stage.id);
        const day = new Date(new Date(fixture.due.nextFollowUpAt).getTime()+8*3600000).toISOString().slice(0,10);
        await page.getByLabel('计划开始日期',{exact:true}).fill(day); await page.getByLabel('计划结束日期',{exact:true}).fill(day);
        await page.locator('select[name=status]').selectOption('all');
        await page.getByRole('button',{name:'查询',exact:true}).click(); await pagination(1).waitFor();
        await page.getByLabel('客户名称',{exact:true}).fill('无匹配的合成客户ZZ'); await page.getByRole('button',{name:'查询',exact:true}).click(); await pagination(0).waitFor();
        await page.getByText(/当前条件下没有客户/).waitFor();
        await page.getByRole('button',{name:'重置',exact:true}).click(); await loaded();
        await page.locator('summary').filter({hasText:'筛选客户'}).click();
        await page.getByRole('link',{name:'团队经营 ↓',exact:true}).click();
        const teamBox = await page.locator('#team-heading').boundingBox(); assert.ok(teamBox.y >= 0 && teamBox.y < height);
        await page.screenshot({path:path.join(evidence,`team-${width}.png`)});
        await page.getByRole('button',{name:fixture.wang.name,exact:true}).click();
        const team = await json(`/api/admin/customer-dashboard?owner=${fixture.wang.id}&status=all`); await pagination(team.total).waitFor();
        assert.equal(new URL(page.url()).searchParams.get('owner'), fixture.wang.id);
        const listBox = await page.locator('#customer-list').boundingBox(); assert.ok(listBox.y < height,'owner drilldown returns to list');
      });
      await check(`${width}px: record filters, 10-row paging, full details and real 25-row Excel export from page two`, async () => {
        await page.goto(base + '/admin/followup-records'); await page.getByText(/共 \d+ 条 · 第/).waitFor();
        assert.equal(await recordRows().count(),10); await firstScreen('records',width,height);
        await setRecordFilters(true);
        await page.getByLabel('客户名称',{exact:true}).fill('明诚');
        await page.locator('select[name=owner]').selectOption(fixture.wang.id); await page.locator('select[name=stage]').selectOption(fixture.stage.id);
        await page.getByLabel('跟进人员',{exact:true}).fill(fixture.wang.name);
        const day = new Date(new Date(fixture.due.nextFollowUpAt).getTime()+8*3600000).toISOString().slice(0,10);
        await page.getByLabel('跟进开始日期',{exact:true}).fill(day); await page.getByLabel('跟进结束日期',{exact:true}).fill(day);
        await page.getByRole('button',{name:'查询记录',exact:true}).click(); await pagination(24).waitFor();
        await page.getByRole('button',{name:'重置',exact:true}).click(); await page.getByText(/共 \d+ 条 · 第/).waitFor();
        await page.getByLabel('客户名称',{exact:true}).fill('明诚'); await page.getByRole('button',{name:'查询记录',exact:true}).click(); await pagination(25).waitFor();
        await setRecordFilters(false);
        const row = recordRows().first(); assert.equal(await row.getAttribute('open'),null);
        await row.locator('summary').focus(); await page.keyboard.press('Enter');
        await row.getByRole('heading',{name:'沟通原文',exact:true}).waitFor();
        await row.getByText('当时计划时间',{exact:true}).waitFor(); await row.getByText(/记录编号：/).waitFor();
        await page.screenshot({path:path.join(evidence,`record-expanded-${width}.png`)});
        await row.locator('summary').focus(); await page.keyboard.press('Enter');
        await page.getByRole('button',{name:'下一页',exact:true}).click(); await pagination(25,2).waitFor();
        const downloadPromise=page.waitForEvent('download'); await page.getByRole('button',{name:'导出 Excel',exact:true}).click();
        const download=await downloadPromise; const file=path.join(evidence,`filtered-records-${width}.xlsx`); await download.saveAs(file);
        const rows=XLSX.utils.sheet_to_json(XLSX.readFile(file).Sheets['正式跟进记录']); assert.equal(rows.length,25);
        const original=XLSX.utils.sheet_to_json(XLSX.readFile('docs/acceptance/2026-11-09-customer-operations/ui-round2/filtered-records-1440.xlsx').Sheets['正式跟进记录']); assert.deepEqual(rows,original);
        await page.getByRole('button',{name:'下一页',exact:true}).click(); await pagination(25,3).waitFor(); assert.equal(await recordRows().count(),5);
        assert.equal(await page.getByRole('button',{name:'下一页',exact:true}).isDisabled(),true);
      });
    }
    await check('Shared shell: 5 pages at 4 widths, navigation, account actions and keyboard',async()=>{
      const shared=[];
      for(const [slug,url] of [['materials','/admin/materials'],['members','/admin/members'],['knowledge','/admin/knowledge'],['ai','/admin/ai'],['wecom','/admin/wecom-toolbar']]) {
        for(const [width,height] of [[1440,900],[1280,900],[390,844],[320,740]]) {
          await page.setViewportSize({width,height});await page.goto(base+url);await page.locator('#admin-main h1').first().waitFor();
          const ready={materials:'行业最佳实践',members:'系统角色',knowledge:'企业知识库尚未启用',ai:'当前模型',wecom:'当前企业'}[slug];
          await page.getByText(ready,{exact:true}).first().waitFor();
          const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.ok(overflow<=1,slug+' '+width+' overflow '+overflow);
          const nav=page.locator('#admin-menu');assert.equal(await nav.locator('a').count(),7);
          if(width<=700) {await page.getByRole('button',{name:'管理导航',exact:true}).focus();await page.keyboard.press('Enter');assert.equal(await nav.isVisible(),true);}
          assert.equal(await nav.locator('a[aria-current="page"]').getAttribute('href'),url);
          if(width<=700)await page.getByRole('button',{name:'收起导航',exact:true}).click();
          await page.locator('.admin-company-info > summary').focus();await page.keyboard.press('Enter');await page.getByText(/经营配置：/).waitFor();await page.keyboard.press('Enter');
          const account=page.locator('.admin-account-menu');await account.locator('summary').focus();await page.keyboard.press('Enter');
          for(const name of ['工作台','我的账号','管理'])assert.equal(await account.getByRole('link',{name,exact:true}).isVisible(),true);
          assert.equal(await account.getByRole('button',{name:'退出登录',exact:true}).isVisible(),true);
          const bounds=await account.locator('.admin-account-items').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width);
          await page.keyboard.press('Escape');assert.equal(await account.getAttribute('open'),null);
          if(width<=700)assert.ok((await page.locator('.admin-sidebar').boundingBox()).height<=61,'compact mobile header on short pages');
          await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(evidence,`${slug}-${width}.png`)});
          shared.push({slug,width,height,overflow,heading:await page.locator('#admin-main h1').first().innerText()});
        }
      }
      fs.writeFileSync(path.join(evidence,'shared-layouts.json'),JSON.stringify(shared,null,2));
      await page.setViewportSize({width:390,height:844});await page.goto(base+'/admin');await loaded();
      await page.locator('.admin-account-menu > summary').click();
      const accountResponse=page.waitForResponse(r=>r.url()===base+'/api/account');
      await page.locator('.admin-account-menu').getByRole('link',{name:'我的账号',exact:true}).click();
      assert.equal((await accountResponse).status(),401);await page.waitForURL(base+'/login');
      await page.getByRole('button',{name:'一键进入管理员测试',exact:true}).click();await page.waitForURL(base+'/admin');await loaded();
      await page.locator('.admin-account-menu > summary').click();const logout=page.waitForResponse(r=>r.url()===base+'/api/auth/logout');
      await page.getByRole('button',{name:'退出登录',exact:true}).click();assert.equal((await logout).status(),200);await page.waitForURL(base+'/login');
      await page.getByRole('button',{name:'一键进入销售测试',exact:true}).click();await page.waitForURL(base+'/');
      assert.equal((await context.request.get(base+'/api/admin')).status(),403);
      await page.goto(base+'/login?redirect=/admin');await page.getByRole('button',{name:'一键进入管理员测试',exact:true}).click();await page.waitForURL(base+'/admin');await loaded();
    });
    await check('Additional record breakpoints, unchanged business data, permissions and runtime',async()=>{
      await page.goto(base+'/admin/followup-records'); await page.getByText(/共 \d+ 条 · 第/).waitFor();
      for(const [width,height] of [[1280,900],[320,740]])await firstScreen('records',width,height);
      const sales=await browser.newContext(); await sales.request.post(base+'/api/auth/test-session',{data:{identity:'test-sales'}});
      assert.equal((await sales.request.get(base+'/api/admin/followup-records')).status(),403);
      assert.equal((await sales.request.get(base+`/api/customers/${fixture.overdue.id}/followups/export`)).status(),404); await sales.close();
      const after=await snapshot(); assert.deepEqual(after,before); assert.deepEqual(errors,[]);
    });
    fs.writeFileSync(path.join(evidence,'results.json'),JSON.stringify({status:'PASS',results,layouts,before,after:await snapshot(),errors},null,2));
    console.log('PASS all round-three focused UI acceptance');
  } catch(error) {
    await page.screenshot({path:path.join(evidence,'failure.png')}).catch(()=>{});
    fs.writeFileSync(path.join(evidence,'results.json'),JSON.stringify({status:'FAIL',results,layouts,error:error.message,errors},null,2));
    throw error;
  } finally { await browser.close(); await db.$disconnect(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
