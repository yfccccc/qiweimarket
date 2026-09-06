const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { chromium } = require("playwright");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const prisma = new PrismaClient();
const credentials = loadTypescriptModule(path.join(root, "lib/auth/production-credentials.ts"));
const baseUrl = `http://127.0.0.1:${process.env.TENANT_ACCEPTANCE_PORT || "3216"}`;
const suffix = crypto.randomBytes(5).toString("hex");
const password = `Tenant-${suffix}-Pass-2026`;
const ids = {
  enterpriseA: `tenant-browser-${suffix}-enterprise-a`, enterpriseB: `tenant-browser-${suffix}-enterprise-b`,
  packA: `tenant-browser-${suffix}-pack-a`, packB: `tenant-browser-${suffix}-pack-b`,
  customerA: `tenant-browser-${suffix}-customer-a`, customerB: `tenant-browser-${suffix}-customer-b`,
  recordA: `tenant-browser-${suffix}-record-a`, recordB: `tenant-browser-${suffix}-record-b`,
  adminA: `tenant-browser-${suffix}-admin-a`, adminB: `tenant-browser-${suffix}-admin-b`,
  salesA: `tenant-browser-${suffix}-sales-a`, salesB: `tenant-browser-${suffix}-sales-b`
};
const accounts = {
  adminA: { id: ids.adminA, enterpriseId: ids.enterpriseA, role: "admin", email: `${ids.adminA}@example.invalid`, name: "隔离验收企业A管理员" },
  salesA: { id: ids.salesA, enterpriseId: ids.enterpriseA, role: "sales", email: `${ids.salesA}@example.invalid`, name: "隔离验收企业A销售" },
  adminB: { id: ids.adminB, enterpriseId: ids.enterpriseB, role: "admin", email: `${ids.adminB}@example.invalid`, name: "隔离验收企业B管理员" },
  salesB: { id: ids.salesB, enterpriseId: ids.enterpriseB, role: "sales", email: `${ids.salesB}@example.invalid`, name: "隔离验收企业B销售" }
};

function analysisJson(label) {
  return JSON.stringify({ summary: `${label}事项`, customerState: "new", realNeed: `${label}关注`, relationshipRead: "待确认",
    cooperationStage: "new", possibility: "待确认", risks: [], strategy: "先核对", recommendedReply: "收到",
    replies: { short: "收到", standard: "收到，我先核对。", detailed: "收到，我先核对后回复您。" },
    recommendedAction: "核对后回复", recommendedArsenalIds: [], recommendedArsenalReasons: {} });
}

async function cleanup() {
  await prisma.$transaction([
    prisma.battleRecord.deleteMany({ where: { id: { in: [ids.recordA, ids.recordB] } } }),
    prisma.customer.deleteMany({ where: { id: { in: [ids.customerA, ids.customerB] } } }),
    prisma.user.deleteMany({ where: { id: { in: Object.values(accounts).map(account => account.id) } } }),
    prisma.businessPack.deleteMany({ where: { id: { in: [ids.packA, ids.packB] } } }),
    prisma.enterprise.deleteMany({ where: { id: { in: [ids.enterpriseA, ids.enterpriseB] } } })
  ]);
}

async function login(page, account) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "load" });
  await page.getByLabel("邮箱").fill(account.email);
  await page.getByLabel("密码").fill(password);
  await Promise.all([
    page.waitForURL(url => url.pathname === "/"),
    page.getByRole("button", { name: "登录", exact: true }).click()
  ]);
  await page.waitForLoadState("load");
}

async function jsonFetch(page, url, options) {
  return page.evaluate(async ({ url, options }) => {
    const response = await fetch(url, options);
    return { status: response.status, body: await response.json().catch(() => null) };
  }, { url, options });
}

async function verifyAccount(browser, accountKey) {
  const account = accounts[accountKey];
  const ownIsA = account.enterpriseId === ids.enterpriseA;
  const own = ownIsA ? { pack: ids.packA, customer: ids.customerA, record: ids.recordA, name: "隔离验收客户A" }
    : { pack: ids.packB, customer: ids.customerB, record: ids.recordB, name: "隔离验收客户B" };
  const foreign = ownIsA ? { pack: ids.packB, customer: ids.customerB, record: ids.recordB, name: "隔离验收客户B" }
    : { pack: ids.packA, customer: ids.customerA, record: ids.recordA, name: "隔离验收客户A" };
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  try {
    await login(page, account);
    const ownUrl = `${baseUrl}/?businessPackId=${encodeURIComponent(own.pack)}&customerId=${encodeURIComponent(own.customer)}`;
    await page.goto(ownUrl, { waitUntil: "load" });
    const body = await page.locator("body").innerText();
    assert.match(body, new RegExp(own.name));
    assert.doesNotMatch(body, new RegExp(foreign.name));
    await page.reload({ waitUntil: "load" });
    assert.match(await page.locator("body").innerText(), new RegExp(own.name));

    const state = await jsonFetch(page, `/api/state?businessPackId=${encodeURIComponent(own.pack)}`);
    assert.equal(state.status, 200);
    assert.deepEqual(state.body.customers.map(customer => customer.id), [own.customer]);
    assert.deepEqual(state.body.records.map(record => record.id), [own.record]);
    const stateForeign = await jsonFetch(page, `/api/state?businessPackId=${encodeURIComponent(foreign.pack)}`);
    assert.equal(stateForeign.status, 404);

    const pageStatuses = {};
    for (const route of ["/", "/wecom-sidebar/advisor", "/wecom-sidebar/customer-sandbox", "/wecom-sidebar/action-log"]) {
      const response = await page.goto(`${baseUrl}${route}?businessPackId=${encodeURIComponent(foreign.pack)}&customerId=${encodeURIComponent(foreign.customer)}`, { waitUntil: "load" });
      pageStatuses[route] = response?.status() ?? 0;
      assert.equal(pageStatuses[route], 404, `${accountKey} ${route} must reject foreign tenant context`);
    }
    await page.goBack({ waitUntil: "load" });
    assert.equal(new URL(page.url()).searchParams.get("customerId"), foreign.customer);
    await page.goto(ownUrl, { waitUntil: "load" });
    assert.match(await page.locator("body").innerText(), new RegExp(own.name));

    const customerPatch = await jsonFetch(page, `/api/customers/${encodeURIComponent(foreign.customer)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ facts: "不应写入", needs: "不应写入", risk: "不应写入", commitments: "不应写入" })
    });
    assert.equal(customerPatch.status, 404);
    const analysis = await jsonFetch(page, "/api/battle/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessPackId: own.pack, customerId: foreign.customer, communication: "跨企业验收，不得写入", analysisSessionId: `cross-${suffix}` })
    });
    assert.equal(analysis.status, 404);
    const record = await jsonFetch(page, "/api/battle/record", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessPackId: own.pack, customerId: foreign.customer, recordId: foreign.record, finalReply: "不应写入", status: "已复制回复" })
    });
    assert.equal(record.status, 404);

    await jsonFetch(page, "/api/auth/logout", { method: "POST" });
    const loggedOut = await page.goto(ownUrl, { waitUntil: "load" });
    assert.equal(loggedOut?.status(), 200);
    assert.equal(new URL(page.url()).pathname, "/login");
    await login(page, account);
    await page.goto(ownUrl, { waitUntil: "load" });
    assert.match(await page.locator("body").innerText(), new RegExp(own.name));
    return {
      enterpriseId: account.enterpriseId, role: account.role, account: account.email,
      expectedCustomers: [own.customer], visibleCustomers: state.body.customers.map(customer => customer.id),
      foreignCustomer: foreign.customer, pageStatuses, stateStatus: stateForeign.status,
      customerContextStatus: customerPatch.status, smartReplyStatus: analysis.status, followupRecordStatus: record.status,
      logoutReloginRefreshBackDirectAddress: "PASS"
    };
  } finally {
    await context.close();
  }
}

async function main() {
  assert.match(process.env.DATABASE_URL || "", /^postgresql:\/\/[^@]*@?127\.0\.0\.1:55434\/marketclaw_main_aligned_qa_acceptance/);
  await cleanup();
  let browser;
  try {
    const passwordHash = await credentials.hashUserPassword(password);
    await prisma.$transaction(async tx => {
      await tx.enterprise.createMany({ data: [{ id: ids.enterpriseA, name: "隔离验收企业A" }, { id: ids.enterpriseB, name: "隔离验收企业B" }] });
      await tx.businessPack.createMany({ data: [
        { id: ids.packA, enterpriseId: ids.enterpriseA, name: "隔离验收业务A", enabled: true },
        { id: ids.packB, enterpriseId: ids.enterpriseB, name: "隔离验收业务B", enabled: true }
      ] });
      await tx.user.createMany({ data: Object.values(accounts).map(account => ({ ...account, passwordHash, enabled: true })) });
      await tx.customer.createMany({ data: [
        { id: ids.customerA, enterpriseId: ids.enterpriseA, businessPackId: ids.packA, name: "隔离验收客户A", contact: "甲经理", stage: "new", coreNeed: "A企业需求", obstacle: "", stakeholderRead: "", lastCommunication: "A企业沟通", risk: "", opportunity: "", nextAction: "A企业下一步" },
        { id: ids.customerB, enterpriseId: ids.enterpriseB, businessPackId: ids.packB, name: "隔离验收客户B", contact: "乙经理", stage: "new", coreNeed: "B企业需求", obstacle: "", stakeholderRead: "", lastCommunication: "B企业沟通", risk: "", opportunity: "", nextAction: "B企业下一步" }
      ] });
      await tx.battleRecord.createMany({ data: [
        { id: ids.recordA, customerId: ids.customerA, businessPackId: ids.packA, operator: accounts.salesA.name, originalCommunication: "A企业沟通", analysisJson: analysisJson("A企业"), finalReply: "A企业回复", arsenalIdsJson: "[]", actionTaken: "已生成建议", nextAction: "A企业下一步" },
        { id: ids.recordB, customerId: ids.customerB, businessPackId: ids.packB, operator: accounts.salesB.name, originalCommunication: "B企业沟通", analysisJson: analysisJson("B企业"), finalReply: "B企业回复", arsenalIdsJson: "[]", actionTaken: "已生成建议", nextAction: "B企业下一步" }
      ] });
    });
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const matrix = [];
    for (const accountKey of ["adminA", "adminB", "salesA", "salesB"]) matrix.push(await verifyAccount(browser, accountKey));
    const unchangedForeignCustomers = await prisma.customer.findMany({ where: { id: { in: [ids.customerA, ids.customerB] } }, orderBy: { id: "asc" }, select: { id: true, coreNeed: true, lastCommunication: true, nextAction: true } });
    assert.deepEqual(unchangedForeignCustomers.map(customer => customer.coreNeed).sort(), ["A企业需求", "B企业需求"]);
    console.log(JSON.stringify({ status: "MULTI_ENTERPRISE_BROWSER_ISOLATION_PASS", matrix, unchangedForeignCustomers }, null, 2));
  } finally {
    if (browser) await browser.close();
    await cleanup();
    const residualRows = await prisma.enterprise.count({ where: { id: { in: [ids.enterpriseA, ids.enterpriseB] } } })
      + await prisma.businessPack.count({ where: { id: { in: [ids.packA, ids.packB] } } })
      + await prisma.user.count({ where: { id: { in: Object.values(accounts).map(account => account.id) } } })
      + await prisma.customer.count({ where: { id: { in: [ids.customerA, ids.customerB] } } })
      + await prisma.battleRecord.count({ where: { id: { in: [ids.recordA, ids.recordB] } } });
    console.log(JSON.stringify({ status: "MULTI_ENTERPRISE_BROWSER_FIXTURE_CLEANUP", residualRows }));
    assert.equal(residualRows, 0);
    await prisma.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
