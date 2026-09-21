const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { chromium } = require("playwright");
const { loadTypescriptModule } = require("./typescript-module-loader");

if (process.argv.includes("--member-visibility")) {
  // Exercise the real GET handler without a database or production fixtures.
  (async () => {
    class AuthenticationRequiredError extends Error {}
    class AuthorizationRequiredError extends Error {}
    let denied = null;
    let queries = 0;
    const own = [
      { id: "a", enterpriseId: "tenant-a", name: "Acceptance owner", email: "admin@acceptance.invalid", role: "admin", enabled: true },
      { id: "b", enterpriseId: "tenant-a", name: "Bootstrap sales", email: "sales@example.invalid", role: "sales", enabled: true },
      { id: "c", enterpriseId: "tenant-a", name: "TEST_ONLY disabled", email: "disabled@normal.test", role: "sales", enabled: false }
    ];
    const foreign = { id: "foreign", enterpriseId: "tenant-b", name: "Other", email: "other@normal.test", role: "admin", enabled: true };
    const empty = { findMany: async ({ where }) => { queries++; assert.equal(where.enterpriseId, "tenant-a"); return []; } };
    const route = loadTypescriptModule(path.join(__dirname, "../app/api/admin/route.ts"), {
      "@/lib/auth-mode": { AuthenticationRequiredError, AuthorizationRequiredError, requireAdminIdentity: async () => {
        if (denied) throw denied;
        return { enterpriseId: "tenant-a", enterpriseName: "Enterprise A" };
      } },
      "@/lib/prisma": { prisma: {
        arsenalItem: empty, replyPhrase: empty, stageOption: empty, actionOption: empty,
        user: { findMany: async ({ where, select }) => {
          queries++; assert.deepEqual(where, { enterpriseId: "tenant-a" });
          assert.deepEqual(Object.keys(select).sort(), ["email", "enabled", "id", "name", "role"]);
          return [...own, foreign].filter(member => member.enterpriseId === where.enterpriseId)
            .map(member => Object.fromEntries(Object.keys(select).map(key => [key, member[key]])));
        } },
        businessPack: { findFirst: async ({ where }) => { assert.equal(where.enterpriseId, "tenant-a"); return null; } }
      } },
      "@/lib/ai/v1-runtime-diagnostic": { v1RuntimeDiagnostic: () => ({ ready: true }) },
      "@/lib/knowledge/knowledge-mvp": { knowledgeMvpEnabled: () => false },
      "@/lib/admin/member-management": {},
      "@/lib/auth/production-credentials": {}
    });
    const response = await route.GET();
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(data.members.map(member => member.id), ["a", "b", "c"]);
    assert.equal(data.members.some(member => member.id === foreign.id), false);
    for (const [error, expected] of [[new AuthenticationRequiredError(), 401], [new AuthorizationRequiredError(), 403]]) {
      denied = error;
      const before = queries;
      assert.equal((await route.GET()).status, expected);
      assert.equal(queries, before, "Denied callers must not query tenant members");
    }
    console.log("MEMBER_VISIBILITY_PASS: names/emails preserved; disabled members manageable; tenant query and authorization enforced");
  })().catch(error => { console.error(error); process.exitCode = 1; });
} else {
assert.notEqual(process.env.NODE_ENV, "production", "Acceptance fixtures are forbidden in production");
const databaseUrl = new URL(process.env.DATABASE_URL || "");
assert.equal(databaseUrl.hostname, "127.0.0.1");
assert.equal(databaseUrl.port, "55440");
assert.equal(databaseUrl.pathname, "/marketclaw_platform_loop_qa");

const baseUrl = `http://127.0.0.1:${process.env.PLATFORM_LOOP_PORT || "3226"}`;
const prisma = new PrismaClient();
const credentials = loadTypescriptModule(path.join(__dirname, "../lib/auth/production-credentials.ts"));
const suffix = crypto.randomBytes(5).toString("hex");
const platform = { id: `platform-${suffix}`, name: "创始记平台验收管理员", email: `platform-${suffix}@acceptance.test` };
const password = `Platform-${suffix}-Pass-2026`;
const enterprisePassword = `Enterprise-${suffix}-Pass-2026`;
const employeePassword = `Employee-${suffix}-Pass-2026`;

async function cleanup() {
  const enterpriseIds = (await prisma.enterprise.findMany({ where: { websiteProvisioning: { platformAdminId: platform.id } }, select: { id: true } })).map(item => item.id);
  if (enterpriseIds.length) {
    const customers = await prisma.customer.findMany({ where: { enterpriseId: { in: enterpriseIds } }, select: { id: true } });
    await prisma.battleRecord.deleteMany({ where: { customerId: { in: customers.map(item => item.id) } } });
    await prisma.customer.deleteMany({ where: { enterpriseId: { in: enterpriseIds } } });
    await prisma.knowledgeSource.deleteMany({ where: { enterpriseId: { in: enterpriseIds } } });
    await prisma.project.deleteMany({ where: { enterpriseId: { in: enterpriseIds } } });
    await prisma.user.deleteMany({ where: { enterpriseId: { in: enterpriseIds } } });
    await prisma.businessPack.deleteMany({ where: { enterpriseId: { in: enterpriseIds } } });
    await prisma.enterpriseWebsiteProvisioning.deleteMany({ where: { enterpriseId: { in: enterpriseIds } } });
    await prisma.enterprise.deleteMany({ where: { id: { in: enterpriseIds } } });
  }
  await prisma.platformAdmin.deleteMany({ where: { id: platform.id } });
}

async function login(page, email, accountPassword, expectedPath) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "load" });
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(accountPassword);
  await Promise.all([
    page.waitForURL(url => url.pathname === expectedPath),
    page.getByRole("button", { name: "登录", exact: true }).click()
  ]);
}

async function jsonFetch(page, url, options = {}) {
  return page.evaluate(async ({ url, options }) => {
    const response = await fetch(url, options);
    return { status: response.status, body: await response.json().catch(() => null) };
  }, { url, options });
}

async function uploadKnowledge(page, name, text, extraEnterpriseId) {
  return page.evaluate(async ({ name, text, extraEnterpriseId }) => {
    const form = new FormData();
    form.set("name", name);
    form.set("text", text);
    if (extraEnterpriseId) form.set("enterpriseId", extraEnterpriseId);
    const response = await fetch("/api/admin/knowledge", { method: "POST", body: form });
    return { status: response.status, body: await response.json().catch(() => null) };
  }, { name, text, extraEnterpriseId });
}

async function main() {
  await cleanup();
  let browser;
  try {
    await prisma.platformAdmin.create({ data: { ...platform, passwordHash: await credentials.hashUserPassword(password), enabled: true } });
    assert.equal(await prisma.user.count({ where: { email: platform.email } }), 0, "platform bootstrap must not promote an enterprise user");
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const platformContext = await browser.newContext();
    const platformPage = await platformContext.newPage();
    await login(platformPage, platform.email, password, "/platform");
    const create = async (label) => jsonFetch(platformPage, "/api/platform/enterprises", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        enterpriseName: `隔离验收企业${label}-${suffix}`,
        administratorName: `${label}企业管理员`,
        administratorEmail: `admin-${label.toLowerCase()}-${suffix}@acceptance.test`,
        administratorPassword: enterprisePassword
      })
    });
    await platformPage.getByLabel("企业名称").fill(`隔离验收企业A-${suffix}`);
    await platformPage.getByLabel("首位管理员姓名").fill("A企业管理员");
    await platformPage.getByLabel("首位管理员邮箱").fill(`admin-a-${suffix}@acceptance.test`);
    await platformPage.getByLabel("初始化密码").fill(enterprisePassword);
    const platformCreateResponse = platformPage.waitForResponse(response => response.url().endsWith("/api/platform/enterprises") && response.request().method() === "POST");
    await platformPage.getByRole("button", { name: "创建企业并开通管理员" }).click();
    const createdAResponse = await platformCreateResponse;
    const createdA = { status: createdAResponse.status(), body: await createdAResponse.json() };
    await platformPage.getByText("企业和首位企业管理员已安全开通。企微授权仍需单独完成。").waitFor();
    assert.equal(await platformPage.getByLabel("企业名称").inputValue(), "", "successful UI provisioning must reset the form");
    const createdB = await create("B");
    assert.equal(createdA.status, 201);
    assert.equal(createdB.status, 201);
    const a = { ...createdA.body, adminEmail: `admin-a-${suffix}@acceptance.test` };
    const b = { ...createdB.body, adminEmail: `admin-b-${suffix}@acceptance.test` };
    const platformList = await jsonFetch(platformPage, "/api/platform/enterprises");
    assert.equal(platformList.status, 200);
    assert.equal(platformList.body.enterprises.length, 2);
    assert.equal("customers" in platformList.body.enterprises[0], false);
    assert.equal("knowledgeSources" in platformList.body.enterprises[0], false);
    const platformPrivateAttempt = await jsonFetch(platformPage, "/api/admin/knowledge");
    assert.notEqual(platformPrivateAttempt.status, 200);
    await platformContext.close();

    const adminAContext = await browser.newContext();
    const adminAPage = await adminAContext.newPage();
    await login(adminAPage, a.adminEmail, enterprisePassword, "/admin");
    const addMember = (page, name, email, role = "sales") => jsonFetch(page, "/api/admin", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "member", name, email, role, password: employeePassword })
    });
    const salesAEmail = `sales-a-${suffix}@acceptance.test`;
    const secondAdminAEmail = `admin-a2-${suffix}@acceptance.test`;
    const salesA = await addMember(adminAPage, "A企业员工", salesAEmail);
    const secondAdminA = await addMember(adminAPage, "A企业第二管理员", secondAdminAEmail, "admin");
    assert.equal(salesA.status, 201);
    assert.equal(secondAdminA.status, 201);
    const knowledgeA = await uploadKnowledge(adminAPage, "A企业专属资料", "A专属交付周期为十五个工作日。", "");
    assert.equal(knowledgeA.status, 201);
    const forgedUpload = await uploadKnowledge(adminAPage, "伪造企业资料", "不得写入。", b.enterprise.id);
    assert.equal(forgedUpload.status, 400);
    const foreignMemberPatch = await jsonFetch(adminAPage, "/api/admin", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "member", id: b.administrator.id, role: "sales", enabled: true })
    });
    assert.equal(foreignMemberPatch.status, 404);
    const platformRoleAttempt = await jsonFetch(adminAPage, "/api/admin", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "member", id: salesA.body.member.id, role: "platform_admin", enabled: true })
    });
    assert.equal(platformRoleAttempt.status, 400);

    const adminBContext = await browser.newContext();
    const adminBPage = await adminBContext.newPage();
    await login(adminBPage, b.adminEmail, enterprisePassword, "/admin");
    const salesBEmail = `sales-b-${suffix}@acceptance.test`;
    const secondAdminBEmail = `admin-b2-${suffix}@acceptance.test`;
    const salesB = await addMember(adminBPage, "B企业员工", salesBEmail);
    const secondAdminB = await addMember(adminBPage, "B企业第二管理员", secondAdminBEmail, "admin");
    assert.equal(salesB.status, 201);
    assert.equal(secondAdminB.status, 201);
    assert.equal((await uploadKnowledge(adminBPage, "B企业专属资料", "B专属交付周期为九十九天。", "")).status, 201);
    const sharedEmail = `shared-${suffix}@acceptance.test`;
    const concurrentEmailCreation = await Promise.all([
      addMember(adminAPage, "并发账号A", sharedEmail),
      addMember(adminBPage, "并发账号B", sharedEmail)
    ]);
    assert.deepEqual(concurrentEmailCreation.map(item => item.status).sort(), [201, 409]);

    const knowledgeListA = await jsonFetch(adminAPage, "/api/admin/knowledge");
    assert.deepEqual(knowledgeListA.body.items.map(item => item.name), ["A企业专属资料"]);
    const knowledgeListB = await jsonFetch(adminBPage, "/api/admin/knowledge");
    assert.deepEqual(knowledgeListB.body.items.map(item => item.name), ["B企业专属资料"]);

    const salesAContext = await browser.newContext();
    const salesAPage = await salesAContext.newPage();
    await login(salesAPage, salesAEmail, employeePassword, "/");
    const customerA = await jsonFetch(salesAPage, "/api/customers", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "A客户", contact: "甲经理", currentConcern: "请确认A专属交付周期" })
    });
    assert.equal(customerA.status, 201);
    const analysisA = await jsonFetch(salesAPage, "/api/battle/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessPackId: a.businessPack.id, customerId: customerA.body.customer.id, communication: "A专属交付周期是多少？", analysisSessionId: `a-${suffix}` })
    });
    assert.equal(analysisA.status, 200);
    assert.equal(analysisA.body.analysis.knowledgeCitations[0].name, "A企业专属资料");
    assert.match(analysisA.body.analysis.knowledgeCitations[0].excerpt, /十五个工作日/);
    const foreignState = await jsonFetch(salesAPage, `/api/state?businessPackId=${encodeURIComponent(b.businessPack.id)}`);
    assert.equal(foreignState.status, 404);
    const foreignCustomerPatch = await jsonFetch(salesAPage, `/api/customers/${encodeURIComponent((await prisma.customer.create({ data: { enterpriseId: b.enterprise.id, businessPackId: b.businessPack.id, name: "B客户", contact: "乙经理", stage: "new", coreNeed: "B需求", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "" }, select: { id: true } })).id)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facts: "越权", needs: "越权", risk: "越权", commitments: "越权" })
    });
    assert.equal(foreignCustomerPatch.status, 404);
    assert.equal((await jsonFetch(salesAPage, "/api/admin/knowledge")).status, 403);

    const secondAdminBContext = await browser.newContext();
    const secondAdminBPage = await secondAdminBContext.newPage();
    await login(secondAdminBPage, secondAdminBEmail, employeePassword, "/admin");
    const demoteB2 = await jsonFetch(adminBPage, "/api/admin", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "member", id: secondAdminB.body.member.id, role: "sales", enabled: true })
    });
    assert.equal(demoteB2.status, 200);
    assert.equal((await jsonFetch(secondAdminBPage, "/api/admin")).status, 403, "demotion must affect an existing session");

    const disableSalesA = await jsonFetch(adminAPage, "/api/admin", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "member", id: salesA.body.member.id, role: "sales", enabled: false })
    });
    assert.equal(disableSalesA.status, 200);
    assert.notEqual((await jsonFetch(salesAPage, "/api/state")).status, 200, "disabled member session must lose data access");

    const concurrent = await Promise.all([
      jsonFetch(adminAPage, "/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "member", id: a.administrator.id, role: "sales", enabled: true }) }),
      jsonFetch(adminAPage, "/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "member", id: secondAdminA.body.member.id, role: "admin", enabled: false }) })
    ]);
    assert.equal(concurrent.filter(item => item.status === 200).length, 1);
    assert.equal(await prisma.user.count({ where: { enterpriseId: a.enterprise.id, role: "admin", enabled: true } }), 1);

    const separation = await prisma.enterprise.findMany({
      where: { id: { in: [a.enterprise.id, b.enterprise.id] } },
      select: { id: true, websiteProvisioning: true, wecomAuthorizations: true }
    });
    assert.equal(separation.every(item => Boolean(item.websiteProvisioning)), true);
    assert.equal(separation.every(item => item.wecomAuthorizations.length === 0), true, "website provisioning must not fabricate active WeCom authorization");

    console.log(JSON.stringify({
      status: "ENTERPRISE_PLATFORM_MINIMUM_LOOP_PASS",
      platformBootstrapSeparate: true,
      enterprisesCreated: 2,
      firstAdminLogin: "PASS",
      memberRoleAndStatusManagement: "PASS",
      existingSessionRevocation: "PASS",
      lastActiveAdministratorConcurrencyGuard: "PASS",
      crossTenantAccountEmailConcurrencyGuard: "PASS",
      knowledgeUploadAndEmployeeUse: "PASS",
      directApiTenantIsolation: "PASS",
      platformPrivateTenantAccess: "DENIED",
      websiteAndWeComProvisioningSeparated: true,
      productionDataUsed: false
    }, null, 2));
    await Promise.all([adminAContext.close(), adminBContext.close(), salesAContext.close(), secondAdminBContext.close()]);
  } finally {
    if (browser) await browser.close();
    await cleanup();
    const residual = await prisma.platformAdmin.count({ where: { id: platform.id } });
    assert.equal(residual, 0);
    await prisma.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
}
