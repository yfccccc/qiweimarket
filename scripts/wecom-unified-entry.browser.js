// Local component acceptance: actual React/components/CSS, synthetic API responses.
// No production, real WeCom OAuth, database or external provider access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const evidence = path.join(root, 'docs/acceptance/2026-11-09-unified-entry');
const temporary = fs.mkdtempSync(path.join(root, '.tmp-unified-entry-'));
fs.mkdirSync(evidence, { recursive: true });
const checks = [];
let server, browser, nextProcess;
const report = { mode: 'LOCAL_COMPONENT_BROWSER_SYNTHETIC_API', realTencentOAuth: 'NOT_TESTED', checks };
const pass = (viewport, check) => checks.push({ viewport, check, result: 'PASS' });

async function prepareFixture() {
  fs.mkdirSync(path.join(temporary, 'app'));
  fs.writeFileSync(path.join(temporary, 'package.json'), JSON.stringify({name:'marketclaw-local-unified-entry-acceptance',private:true}));
  fs.writeFileSync(path.join(temporary, 'next.config.js'), 'module.exports={devIndicators:false,experimental:{externalDir:true},typescript:{ignoreBuildErrors:false}};');
  fs.writeFileSync(path.join(temporary, 'tsconfig.json'), JSON.stringify({compilerOptions:{target:'ES2022',lib:['dom','es2022'],jsx:'react-jsx',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,strict:true,skipLibCheck:true,baseUrl:root,paths:{'@/*':['./*']}},include:['app/**/*.tsx'],exclude:['node_modules']}));
  fs.writeFileSync(path.join(temporary, 'app/layout.tsx'), 'import "@/app/globals.css"; import "@/app/admin/admin.css"; export default function Layout({children}:{children:React.ReactNode}) {return <html lang="zh-CN"><body>{children}</body></html>;}');
  fs.writeFileSync(path.join(temporary, 'app/page.tsx'), `
'use client';
import { useEffect, useState } from 'react';
import { WecomSalesWorkspace } from '@/components/wecom-sales-workspace';
import { WecomToolbarConfiguration, WecomConnectionOverview } from '@/components/admin/wecom-toolbar-configuration';
import { buildWecomToolbarConfiguration } from '@/lib/wecom-toolbar-configuration';
import { PlatformShell } from '@/components/platform/platform-shell';
const items = buildWecomToolbarConfiguration('https://market.zhengmu.cn');
export default function AcceptancePage() {
 const [mode,setMode] = useState('');
 useEffect(()=>setMode(new URLSearchParams(location.search).get('view') || ''),[]);
 return <>
  <p style={{margin:'0',padding:'8px 20px',background:'#fff5dc',fontSize:12}}>本地组件验收 · 合成数据 · 未连接真实企业微信</p>
  {mode ? <PlatformShell administrator={{name:'本地测试管理员',email:'synthetic@example.invalid'}}><h1>企微入口配置</h1>
    {mode === 'enterprise' ? <WecomConnectionOverview items={items} status={{enterpriseName:'本地验收企业',connection:'local_not_connected',corpId:null,memberCount:null,permissionStatus:'未连接',lastSyncAt:null,canConnect:false}} /> : <WecomToolbarConfiguration items={items} />}
  </PlatformShell> : <WecomSalesWorkspace initialTab="reply" enterpriseName="MarketClaw 本地验收" />}
 </>;
}`);
}

async function main() {
  await prepareFixture();
  server = http.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve)); server = null;
  const base = `http://127.0.0.1:${port}`;
  const env = {};
  for (const key of ['SystemRoot','WINDIR','PATH','PATHEXT','TEMP','TMP','APPDATA','LOCALAPPDATA','USERPROFILE']) if(process.env[key]) env[key]=process.env[key];
  Object.assign(env,{NEXT_TELEMETRY_DISABLED:'1',MARKETCLAW_WECOM_NOTIFICATION_WORKER:'false'});
  nextProcess = spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','--webpack','-H','127.0.0.1','-p',String(port)],{cwd:temporary,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let output='';
  nextProcess.stdout.on('data',chunk=>output=(output+chunk).slice(-8000));
  nextProcess.stderr.on('data',chunk=>output=(output+chunk).slice(-8000));
  for(let i=0;i<90;i++) {
    try { const response=await fetch(base,{signal:AbortSignal.timeout(3000)}); if(response.ok) break; } catch {}
    if(i===89 || nextProcess.exitCode!==null) throw Error('Local fixture failed: '+output);
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [390, 1280, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    const errors = [], requests = [], forbidden = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      requests.push(url.pathname);
      if (url.origin !== base) { forbidden.push(url.origin); await route.abort(); return; }
      if (url.pathname === '/api/sales/arsenal') { await route.fulfill({ json: { items: [], stages: [] } }); return; }
      if (url.pathname.startsWith('/api/')) { await route.fulfill({ status: 503, json: { code: 'SDK_UNAVAILABLE' } }); return; }
      await route.continue();
    });
    for (const view of ['platform', 'enterprise']) {
      await page.goto(`${base}/?view=${view}`);
      const cards = page.locator('.admin-toolbar-list > [role="listitem"]');
      await cards.waitFor();
      assert.equal(await cards.count(), 1);
      assert.equal(await cards.locator('strong').innerText(), 'MarketClaw');
      assert.equal(await cards.locator('code').innerText(), 'https://market.zhengmu.cn/wecom?target=reply');
      assert.equal(await page.getByText('统一入口已生成', { exact: true }).count(), 1);
      const button = page.getByRole('button', { name: '一键复制统一入口配置', exact: true });
      await button.click();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'MarketClaw = https://market.zhengmu.cn/wecom?target=reply');
      await page.getByRole('status').filter({ hasText: '已复制 MarketClaw 名称和完整 URL。' }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: path.join(evidence, `${view}-${width}.png`), fullPage: true });
      pass(width, `${view}: single exact entry, honest status, complete clipboard, no overflow`);
    }
    await page.goto(base);
    const nav = page.getByRole('navigation', { name: '销售功能' });
    await nav.waitFor();
    const names = ['智能回复', '参谋部', '武器库', '跟进记录'];
    assert.equal(await nav.getByRole('button').count(), 4);
    assert.equal(await nav.locator('svg[aria-hidden="true"][focusable="false"]').count(), 4);
    assert.equal(await nav.getByRole('button', { name: names[0], exact: true }).getAttribute('aria-current'), 'page');
    const icons = await nav.locator('svg').evaluateAll(nodes => nodes.map(n => ({ content: n.innerHTML, width: n.getBoundingClientRect().width, height: n.getBoundingClientRect().height, stroke: n.getAttribute('stroke-width') })));
    assert.equal(new Set(icons.map(i => i.content)).size, 4);
    for (const icon of icons) assert.deepEqual([icon.width, icon.height, icon.stroke], [24, 24, '1.75']);
    const boxes = await nav.getByRole('button').evaluateAll(nodes => nodes.map(n => ({ x:n.getBoundingClientRect().x, y:n.getBoundingClientRect().y, w:n.getBoundingClientRect().width, h:n.getBoundingClientRect().height, fits:n.scrollWidth<=n.clientWidth })));
    assert.ok(boxes.every(box => Math.abs(box.y - boxes[0].y) < 1 && Math.abs(box.w - boxes[0].w) < 1 && box.h >= 44 && box.fits));
    pass(width, 'four equal columns, distinct 24px line icons, labels, reply default');
    for (const [index, name] of names.entries()) {
      const button = nav.getByRole('button', { name, exact: true });
      await button.click();
      assert.equal(await button.getAttribute('aria-current'), 'page');
      const contrast = await button.evaluate(element => {
        const style = getComputedStyle(element);
        function luminance(color) {
          const rgb = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(c => c / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
          return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
        }
        const a = luminance(style.color), b = luminance(style.backgroundColor);
        return (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
      });
      assert.ok(contrast >= 4.5, `${name} selected/hover contrast ${contrast}`);
      assert.equal(await nav.locator('[aria-current="page"]').count(), 1);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (index === 2) await page.getByText('全部资料与筛选', { exact: false }).waitFor();
      if (index === 3) await page.getByText('请先明确选择客户，再记录实际沟通结果。当前回复未关联客户。').waitFor();
      await page.screenshot({ path: path.join(evidence, `${['reply','advisor','arsenal','followup'][index]}-${width}.png`), fullPage: true });
    }
    const reply = nav.getByRole('button', { name: names[0], exact: true });
    await reply.focus();
    await page.keyboard.press('Tab');
    assert.equal(await nav.getByRole('button', { name: names[1], exact: true }).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Enter');
    assert.equal(await nav.getByRole('button', { name: names[1], exact: true }).getAttribute('aria-current'), 'page');
    assert.equal(await nav.getByRole('button', { name: names[1], exact: true }).evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    await page.keyboard.press('Tab'); await page.keyboard.press('Space');
    assert.equal(await nav.getByRole('button', { name: names[2], exact: true }).getAttribute('aria-current'), 'page');
    assert.ok(!requests.some(url => /oauth|\/wecom\?/.test(url)));
    assert.deepEqual(forbidden, []); assert.deepEqual(errors, []);
    pass(width, 'all four switch locally; keyboard Tab/Enter/Space and focus; zero OAuth or external requests; zero React errors');
    await context.close();
  }
  report.result = 'PASS';
}
main().catch(error => { report.result = 'FAIL'; report.error = error.message; console.error(error.message); process.exitCode = 1; }).finally(async () => {
  fs.writeFileSync(path.join(evidence, 'browser-results.json'), JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  if (nextProcess && nextProcess.exitCode === null) {
    try { execFileSync('taskkill',['/PID',String(nextProcess.pid),'/T','/F'],{windowsHide:true,stdio:'pipe'}); }
    catch (error) { try { process.kill(nextProcess.pid, 0); throw error; } catch (probe) { if (probe.code !== 'ESRCH') throw probe; } }
  }
  // Only the unique directory created by this invocation is removed.
  assert.equal(path.dirname(temporary), root);
  assert.ok(path.basename(temporary).startsWith('.tmp-unified-entry-'));
  fs.rmSync(temporary, { recursive: true, force: true });
  report.temporaryResources = 'browser/server stopped; task bundle removed';
  fs.writeFileSync(path.join(evidence, 'browser-results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
});
