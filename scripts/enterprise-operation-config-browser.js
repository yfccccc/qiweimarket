const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const baseUrl = process.env.ENTERPRISE_OPERATION_CONFIG_URL || "http://127.0.0.1:34567";

async function jsonFetch(page, url, options = {}) {
  return page.evaluate(async ({ url, options }) => {
    const response = await fetch(url, options);
    return { status: response.status, body: await response.json().catch(() => null) };
  }, { url, options });
}

async function selectIdentity(page, identity) {
  const response = await page.request.post(`${baseUrl}/api/auth/test-session`, { data: { identity } });
  assert.equal(response.status(), 200);
}

(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const admin = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await admin.newPage();
    await selectIdentity(page, "test-admin");
    await page.goto(`${baseUrl}/admin/materials`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "企业经营配置", exact: true }).waitFor();
    await page.getByRole("link", { name: /客户管理/ }).waitFor();
    for (const label of ["客户管理", "销售流程", "沟通策略", "销售武器库"]) assert.equal(await page.getByRole("link", { name: new RegExp(label) }).isVisible(), true, await page.locator("body").innerText());

    await page.getByRole("link", { name: /客户管理/ }).click();
    await page.getByRole("button", { name: "一键启用默认模板" }).click();
    await page.locator('input[value="企业客户"]').waitFor();
    assert.equal(await page.locator('input[value="企业客户"]').count(), 1);
    assert.equal(await page.locator('input[value="高价值客户"]').count(), 1);

    await page.goto(`${baseUrl}/admin/materials/stages`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "一键启用默认阶段" }).click();
    await page.getByText("经营阶段模板已启用。").waitFor();
    assert.equal(await page.locator(".operation-stage-heading").count(), 7);

    await page.goto(`${baseUrl}/admin/materials/rules`, { waitUntil: "networkidle" });
    await page.getByLabel("规则内容", { exact: true }).first().fill("统一使用清晰、专业且可验证的表达。");
    await page.getByRole("button", { name: "新增沟通规则" }).click();
    await page.getByText("已添加沟通规则。").waitFor();
    assert.ok(await page.locator("textarea").evaluateAll((nodes, value) => nodes.filter(node => node.value === value).length, "统一使用清晰、专业且可验证的表达。") >= 1);

    await page.goto(`${baseUrl}/admin/materials/arsenal`, { waitUntil: "networkidle" });
    await page.getByLabel("资料名称").first().fill("经营配置验收产品资料");
    await page.getByLabel("说明").first().fill("仅用于本地隔离验收");
    await page.getByLabel("关联经营阶段").first().selectOption({ label: "新客户" });
    await page.getByRole("button", { name: "新增销售武器" }).click();
    await page.getByText("已添加销售武器。").waitFor();
    assert.ok(await page.locator('input[value="经营配置验收产品资料"]').count() >= 1);

    const forgedTenant = await jsonFetch(page, "/api/admin/operation-config", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "customer_tag", name: "伪造租户", description: "必须拒绝", tenantId: "another-tenant" })
    });
    assert.equal(forgedTenant.status, 400);

    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`${baseUrl}/admin/materials`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "企业经营配置", exact: true }).waitFor();
    await page.getByRole("link", { name: /客户管理/ }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "企业经营配置", exact: true }).isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "320px page must not overflow horizontally");
    await admin.close();

    const sales = await browser.newContext(); const salesPage = await sales.newPage();
    await selectIdentity(salesPage, "test-sales");
    await salesPage.goto(`${baseUrl}/`, { waitUntil: "load" });
    assert.equal((await jsonFetch(salesPage, "/api/admin/operation-config")).status, 403);
    await sales.close();

    console.log(JSON.stringify({ enterpriseAdmin: "PASS", salesDenied: "PASS", fourModules: "PASS", createAndEditPaths: "PASS", forgedTenantRejected: "PASS", desktopAnd320px: "PASS" }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
