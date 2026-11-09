// Temporary owner preview of the already-validated local synthetic environment.
// Uses only the existing non-production test-session endpoint, never saved password sessions.
const { chromium } = require('playwright');
const fs = require('node:fs');
async function main() {
  const browser = await chromium.launch({ headless: false, channel: 'msedge' });
  const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
  const mode = await context.request.get('http://127.0.0.1:3217/api/auth/test-session');
  if (!(await mode.json()).testAuthAvailable) throw new Error('Local AUTH_MODE=test is required');
  const session = await context.request.post('http://127.0.0.1:3217/api/auth/test-session', { data: { identity: 'test-admin' } });
  if (!session.ok()) throw new Error('Local test session unavailable');
  const dashboard = await context.newPage();
  await dashboard.goto('http://127.0.0.1:3217/admin');
  await dashboard.getByRole('heading', { name: '驾驶舱', exact: true }).waitFor();
  const records = await context.newPage();
  await records.goto('http://127.0.0.1:3217/admin/followup-records');
  await records.getByRole('heading', { name: '跟进记录', exact: true }).waitFor();
  await dashboard.bringToFront();
  fs.writeFileSync('.local-customer-test/preview-browser.pid', String(process.pid));
  console.log('Authenticated local synthetic preview opened: dashboard and followup records.');
  await new Promise(resolve => browser.on('disconnected', resolve));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
