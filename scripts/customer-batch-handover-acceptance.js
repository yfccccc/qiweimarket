const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { chromium, request } = require("playwright");
const { loadTypescriptModule } = require("./typescript-module-loader");

const database = new URL(process.env.DATABASE_URL || "");
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.port, "55452");
assert.equal(database.pathname, "/marketclaw_batch_handover_v1");
const baseURL = "http://127.0.0.1:3228";
const apiPath = "/api/admin/customer-assignments/batch";
const db = new PrismaClient();
const evidence = process.env.BATCH_EVIDENCE_DIR;
const scenarios = [];
const pass = name => { scenarios.push(name); console.log(`PASS ${name}`); };

async function fixtures() {
  const suffix = randomUUID();
  const password = `Local-Only-${suffix}`;
  const { hashUserPassword } = loadTypescriptModule(path.resolve("lib/auth/production-credentials.ts"));
  const passwordHash = await hashUserPassword(password);
  const enterprise = await db.enterprise.create({ data: { name: "合成验收 · 客户交接企业" } });
  const foreign = await db.enterprise.create({ data: { name: "合成验收 · 外部企业" } });
  async function member(name, role, company = enterprise, enabled = true) {
    const email = `${randomUUID()}@example.invalid`;
    const identity = await db.unifiedUser.create({ data: { email, name, passwordHash } });
    return db.user.create({ data: { enterpriseId: company.id, identityId: identity.id, email, name, role, enabled, passwordHash } });
  }
  const [admin, secondAdmin, sales, receiver, disabled, outsider] = await Promise.all([
    member("管理员甲", "admin"), member("管理员乙", "admin"), member("销售甲", "sales"),
    member("销售乙", "sales"), member("停用成员", "sales", enterprise, false), member("外部管理员", "admin", foreign)
  ]);
  const pack = await db.businessPack.create({ data: { enterpriseId: enterprise.id, id: `batch-${suffix}`, name: "客户交接测试", enabled: true } });
  const foreignPack = await db.businessPack.create({ data: { enterpriseId: foreign.id, id: `foreign-${suffix}`, name: "外部测试", enabled: true } });
  const stage = await db.stageOption.create({ data: { enterpriseId: enterprise.id, value: "sample", label: "样品确认" } });
  const tag = await db.customerTag.create({ data: { enterpriseId: enterprise.id, name: "展会重点" } });
  async function customer(name, attributes = {}) {
    return db.customer.create({ data: { enterpriseId: enterprise.id, businessPackId: pack.id, name, stage: "new", contact: "", source: "manual",
      coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "",
      createdByUserId: sales.id, ...attributes } });
  }
  const a = await customer("合成客户 A", { ownerUserId: sales.id, currentStageId: stage.id, source: "manual:exhibition" });
  const b = await customer("合成客户 B", { ownerUserId: sales.id });
  const c = await customer("合成客户 C", { source: "wecom", wecomExternalUserId: `local-${suffix}` });
  const d = await customer("合成客户 D", { currentStageId: stage.id, source: "manual:exhibition" });
  await db.customerTagAssignment.createMany({ data: [a, d].map(({ id }) => ({ enterpriseId: enterprise.id, customerId: id, tagId: tag.id })) });
  const others = await Promise.all(Array.from({ length: 10 }, (_, index) => customer(`合成客户 F${index}`, { ownerUserId: receiver.id })));
  const hidden = await customer("不进入经营范围的验收资料", { source: "test_fixture_batch" });
  const outCustomer = await customer("外部企业客户", { enterpriseId: foreign.id, businessPackId: foreignPack.id, createdByUserId: outsider.id });
  const history = await db.battleRecord.create({ data: { customerId: a.id, businessPackId: pack.id, operator: sales.name, operatorUserId: sales.id,
    originalCommunication: "合成沟通记录", analysisJson: "{}", finalReply: "", arsenalIdsJson: "[]", actionTaken: "电话", nextAction: "回访",
    followUpAt: new Date("2026-12-01T02:00:00Z"), createdAt: new Date("2026-11-10T02:00:00Z") } });
  const draft = await db.salesFollowupDraft.create({ data: { enterpriseId: enterprise.id, businessPackId: pack.id, customerId: a.id,
    userId: sales.id, sourceHash: suffix, sourceText: "合成个人草稿", fieldsJson: "{}" } });
  return { enterprise, admin, secondAdmin, sales, receiver, disabled, outsider, a, b, c, d, others, hidden, outCustomer, history, draft, stage, tag, password, customer };
}

async function login(context, user, password) {
  const response = await context.post("/api/auth/login", { data: { email: user.email, password } });
  assert.equal(response.status(), 200, `synthetic sign-in for ${user.name}`);
}

async function call(context, data, status = 200) {
  const response = await context.post(apiPath, { data });
  assert.equal(response.status(), status, `${data.action}: ${(await response.json()).code ?? "ok"}`);
  return response.json();
}
const preview = (context, ownerUserId, selection, status) => call(context, { action: "preview", ownerUserId, selection }, status);
const commit = (context, token, status) => call(context, { action: "commit", token }, status);
const snapshot = customer => db.customer.findUniqueOrThrow({ where: { id: customer.id } });
const pick = (...customers) => ({ customerIds: customers.map(customer => customer.id) });

async function verifyBrowser(f, browser) {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ baseURL, viewport: { width, height: 900 } });
    try {
      await login(context.request, f.admin, f.password);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(width === 1440 ? "/admin" : "/admin/materials/customers");
      await page.getByRole("link", { name: "批量分配 / 批量交接" }).click();
      await page.getByRole("heading", { name: "批量分配 / 批量交接" }).waitFor();
      if (width === 1440) {
        const choice = page.getByRole("checkbox", { name: /合成客户 A/ });
        await choice.focus();
        await page.keyboard.press("Space");
        assert.equal(await choice.isChecked(), true);
        await page.getByRole("button", { name: "下一页" }).click();
        await page.getByText("已选 1 位客户。", { exact: true }).waitFor();
        await page.getByRole("button", { name: "上一页" }).click();
        await page.getByRole("checkbox", { name: /合成客户 B/ }).check();
        await page.getByLabel("接收负责人").selectOption(f.receiver.id);
      } else {
        await page.getByRole("button", { name: "仅看未分配" }).click();
        await page.getByText("共 2 条 · 第 1 / 1 页", { exact: true }).waitFor();
        await page.getByRole("button", { name: "全选当前筛选结果" }).click();
        await page.getByRole("button", { name: "认领给我" }).click();
        assert.equal(await page.getByLabel("接收负责人").inputValue(), f.admin.id);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      if (evidence) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(evidence, `list-${width}.png`), fullPage: true });
      }
      await page.getByRole("button", { name: "预览交接" }).click();
      const heading = page.getByRole("heading", { name: "交接预览" });
      await heading.waitFor();
      assert.equal(await heading.evaluate(element => document.activeElement === element), true);
      assert.equal(await page.getByRole("list", { name: "交接预览名单" }).getByRole("listitem").count(), 2);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      if (evidence) await page.screenshot({ path: path.join(evidence, `preview-${width}.png`), fullPage: true });
      await page.getByRole("button", { name: "返回修改" }).click();
      await page.getByRole("button", { name: "预览交接" }).waitFor();
      assert.deepEqual(errors, []);
      pass(`Edge ${width}px entry, selection, keyboard or touch-sized controls, preview and cancel`);
    } finally { await context.close(); }
  }
}

async function main() {
  const f = await fixtures();
  const contexts = await Promise.all(Array.from({ length: 5 }, () => request.newContext({ baseURL })));
  const [admin, secondAdmin, sales, outsider, guest] = contexts;
  let browser;
  try {
    await Promise.all([f.admin, f.secondAdmin, f.sales, f.outsider].map((user, index) => login(contexts[index], user, f.password)));
    assert.equal((await guest.get(apiPath)).status(), 401);
    assert.equal((await sales.get(apiPath)).status(), 403);
    await preview(sales, f.receiver.id, pick(f.a), 403);
    await preview(admin, f.receiver.id, pick(f.a, f.outCustomer), 404);
    await preview(outsider, f.outsider.id, pick(f.a), 404);
    await preview(admin, f.outsider.id, pick(f.a), 400);
    await preview(admin, f.disabled.id, pick(f.a), 400);
    await preview(admin, f.receiver.id, pick(f.hidden), 404);
    pass("anonymous, sales, cross-enterprise and disabled recipients denied");

    const list = await (await admin.get(apiPath)).json();
    assert.equal(list.total, 14);
    assert.equal(list.rows.length, 10);
    assert.equal((await (await admin.get(apiPath + "?page=2")).json()).rows.length, 4);
    const ownerOnly = await preview(admin, f.receiver.id, { filters: { owner: f.sales.id } });
    assert.deepEqual(ownerOnly.rows.map(row => row.id), [f.a.id, f.b.id]);
    const filtered = await preview(admin, f.receiver.id, { filters: { source: "manual:exhibition", tag: f.tag.id, stage: f.stage.id } });
    assert.deepEqual(filtered.rows.map(row => row.id), [f.a.id, f.d.id]);
    assert.equal(await db.customerHandover.count({ where: { enterpriseId: f.enterprise.id } }), 0);
    await commit(secondAdmin, filtered.token, 400);
    await commit(admin, `X${filtered.token.slice(1)}`, 400);
    await db.user.update({ where: { id: f.receiver.id }, data: { enabled: false } });
    await commit(admin, filtered.token, 400);
    assert.equal(await db.customerHandover.count({ where: { enterpriseId: f.enterprise.id } }), 0);
    await db.user.update({ where: { id: f.receiver.id }, data: { enabled: true } });
    pass("server filters owner/source/tag/stage; preview is read-only, actor-bound and rechecks recipient");

    browser = await chromium.launch({ channel: "msedge", headless: true });
    await verifyBrowser(f, browser);
    const repeated = await Promise.all([commit(admin, filtered.token), commit(admin, filtered.token)]);
    assert.deepEqual(repeated.map(result => result.alreadyApplied).sort(), [false, true]);
    for (const customer of [f.a, f.d]) {
      assert.equal((await snapshot(customer)).ownerUserId, f.receiver.id);
      assert.equal((await snapshot(customer)).assignmentVersion, 1);
      assert.equal(await db.customerHandover.count({ where: { customerId: customer.id } }), 1);
    }
    pass("filtered handover and concurrent retry write exactly one history per customer");

    const stale = await preview(admin, f.admin.id, pick(f.a, f.b));
    const single = await admin.post(`/api/customers/${f.a.id}/assignment`, {
      data: { ownerUserId: f.sales.id, expectedVersion: 1, requestId: randomUUID(), note: "单客户回归" }
    });
    assert.equal(single.status(), 200);
    const rejection = await commit(admin, stale.token, 409);
    assert.deepEqual(rejection.customers.map(customer => customer.id), [f.a.id]);
    assert.deepEqual(await snapshot(f.b), f.b);
    assert.equal(await db.customerHandover.count({ where: { customerId: f.b.id } }), 0);
    assert.equal((await commit(admin, filtered.token)).alreadyApplied, true);
    pass("single handover, stale batch rollback and retry after later handover");

    const claim = await preview(admin, f.admin.id, { filters: { owner: "unassigned" } });
    assert.deepEqual(claim.rows.map(row => row.id), [f.c.id]);
    const newCustomer = await f.customer("合成客户 E");
    assert.deepEqual((await commit(admin, claim.token, 409)).customers.map(row => row.id), [newCustomer.id]);
    assert.equal((await snapshot(f.c)).ownerUserId, null);
    const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 900 }, isMobile: true, hasTouch: true });
    try {
      await login(phone.request, f.admin, f.password);
      const page = await phone.newPage();
      await page.goto("/admin/customers/assignment?owner=unassigned");
      await page.getByText("共 2 条 · 第 1 / 1 页", { exact: true }).waitFor();
      await page.getByRole("button", { name: "全选当前筛选结果" }).tap();
      await page.getByRole("button", { name: "认领给我" }).tap();
      await page.getByRole("button", { name: "预览交接" }).tap();
      await page.getByRole("button", { name: "确认分配 2 位客户" }).tap();
      await page.getByText("已完成 2 位客户的分配。", { exact: true }).waitFor();
      await page.getByText("当前筛选下没有客户。").waitFor();
      pass("390px touch flow confirms unassigned claim and refreshes the filtered list");
    } finally { await phone.close(); }
    assert.equal((await snapshot(f.c)).ownerUserId, f.admin.id);
    assert.equal((await snapshot(f.c)).wecomExternalUserId, f.c.wecomExternalUserId);
    pass("unassigned claim requires fresh scope when a new customer matches");

    const [r1, r2] = f.others;
    const left = await preview(admin, f.sales.id, pick(r1, r2));
    const right = await preview(secondAdmin, f.secondAdmin.id, pick(r2));
    const races = await Promise.all([admin.post(apiPath, { data: { action: "commit", token: left.token } }),
      secondAdmin.post(apiPath, { data: { action: "commit", token: right.token } })]);
    assert.deepEqual(races.map(response => response.status()).sort(), [200, 409]);
    assert.deepEqual((await races.find(response => response.status() === 409).json()).customers.map(customer => customer.id), [r2.id]);
    assert.equal((await snapshot(r1)).ownerUserId, races[0].ok() ? f.sales.id : f.receiver.id);
    pass("overlapping batches from two administrators have one winner and name the conflict");

    const originalOwner = await preview(admin, f.admin.id, { filters: { owner: f.sales.id } });
    assert.ok(originalOwner.rows.some(row => row.id === f.b.id));
    assert.equal((await commit(admin, originalOwner.token)).count, originalOwner.rows.length);
    assert.equal((await snapshot(f.b)).ownerUserId, f.admin.id);
    pass("bulk transfer by original owner");

    const beforeAll = await db.customer.findMany({ where: { enterpriseId: f.enterprise.id }, orderBy: { id: "asc" } });
    const everything = await preview(admin, f.receiver.id, { filters: {} });
    assert.equal(everything.rows.length, 15);
    const applied = await commit(admin, everything.token);
    assert.equal(applied.count + applied.unchanged, 15);
    const afterAll = await db.customer.findMany({ where: { enterpriseId: f.enterprise.id }, orderBy: { id: "asc" } });
    const identityFields = ({ ownerUserId: _owner, assignmentVersion: _version, ...customer }) => customer;
    assert.deepEqual(afterAll.map(identityFields), beforeAll.map(identityFields));
    assert.ok(afterAll.filter(customer => customer.id !== f.hidden.id).every(customer => customer.ownerUserId === f.receiver.id));
    assert.deepEqual(await snapshot(f.outCustomer), f.outCustomer);
    assert.deepEqual(await snapshot(f.hidden), f.hidden);
    assert.equal(await db.battleRecord.count({ where: { customer: { enterpriseId: f.enterprise.id } } }), 1);
    assert.deepEqual(await db.battleRecord.findUnique({ where: { id: f.history.id } }), f.history);
    assert.deepEqual(await db.salesFollowupDraft.findUnique({ where: { id: f.draft.id } }), f.draft);
    const noChange = await preview(admin, f.receiver.id, { filters: {} });
    assert.equal((await commit(admin, noChange.token)).count, 0);
    pass("all pages transfer; existing owners, customer IDs, creator, history, draft and WeCom identity preserved where required");

    if (evidence) fs.writeFileSync(path.join(evidence, "result.json"), JSON.stringify({ status: "PASS", scenarios, productionChanged: false }, null, 2) + "\n");
    console.log("CUSTOMER_BATCH_HANDOVER_ACCEPTANCE_PASS");
  } finally {
    await browser?.close();
    await Promise.all(contexts.map(context => context.dispose()));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
