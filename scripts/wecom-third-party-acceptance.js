const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const source = file => fs.readFileSync(path.join(root, file), "utf8");
process.env.WECOM_SUITE_ID = "wwsynthetic_suite_acceptance";
process.env.WECOM_SUITE_SECRET = randomBytes(32).toString("base64url");
process.env.WECOM_CREDENTIAL_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.WECOM_APP_ORIGIN = "https://market.zhengmu.cn";
process.env.MARKETCLAW_SESSION_SECRET = randomBytes(48).toString("base64url");

const credentials = new Map();
const authorizations = new Map();
const enterprises = [];
const packs = [];
const users = [];
const bindings = [];
let credentialUpdates = 0;
const key = (suiteId, corpId) => `${suiteId}:${corpId}`;

const tx = {
  wecomAuthorization: {
    findFirst: async ({ where }) => [...authorizations.values()].find(item => item.lastAuthCodeHash === where.lastAuthCodeHash) || null,
    findUnique: async ({ where }) => authorizations.get(key(where.suiteId_corpId.suiteId, where.suiteId_corpId.corpId)) || null,
    create: async ({ data }) => { const value = { ...data, updatedAt: new Date(), cancelledAt: null }; authorizations.set(key(data.suiteId, data.corpId), value); return value; },
    update: async ({ where, data }) => { const k = key(where.suiteId_corpId.suiteId, where.suiteId_corpId.corpId); const value = { ...authorizations.get(k), ...data, updatedAt: new Date() }; authorizations.set(k, value); return value; },
    updateMany: async ({ where, data }) => { const k = key(where.suiteId, where.corpId); const current = authorizations.get(k); if (!current || current.authorizationStatus === "cancelled") return { count: 0 }; authorizations.set(k, { ...current, ...data }); return { count: 1 }; }
  },
  enterprise: { create: async ({ data }) => { const value = { id: `enterprise-${enterprises.length + 1}`, ...data }; enterprises.push(value); return value; } },
  businessPack: { create: async ({ data }) => { packs.push(data); return data; } },
  user: { create: async ({ data }) => { const value = { id: `user-${users.length + 1}`, ...data }; users.push(value); return value; } },
  wecomEmployeeBinding: { create: async ({ data }) => { bindings.push(data); return data; } }
};

const prisma = {
  wecomSuiteCredential: {
    findUnique: async ({ where }) => credentials.get(where.suiteId) || null,
    create: async ({ data }) => { const value = { ...data, createdAt: new Date(), updatedAt: new Date() }; credentials.set(data.suiteId, value); return value; },
    update: async ({ where, data }) => { credentialUpdates += 1; const value = { ...credentials.get(where.suiteId), ...data, updatedAt: new Date() }; credentials.set(where.suiteId, value); return value; }
  },
  wecomAuthorization: tx.wecomAuthorization,
  $transaction: async callback => callback(tx)
};

let exchangeInvocations = 0;
let exchange = {
  corpId: "wwcorp_yuanpei_synthetic",
  corpName: "原配精材（合成验收）",
  permanentCode: "synthetic-permanent-code-one",
  agentId: "1000002",
  authUserId: "synthetic-admin-user",
  rawAuthInfo: {}
};
const providerStub = {
  clearWecomProviderCaches() {},
  exchangePermanentCode: async () => { exchangeInvocations += 1; return exchange; },
  getAuthInfo: async () => ({ agentId: "1000003" })
};
const service = loadTypescriptModule(path.join(root, "lib/wecom/authorization-service.ts"), {
  "@/lib/prisma": { prisma },
  "@/lib/wecom/provider-client": providerStub
});
const secretStore = loadTypescriptModule(path.join(root, "lib/wecom/secret-store.ts"));

(async () => {
  const message = `<xml><SuiteId><![CDATA[${process.env.WECOM_SUITE_ID}]]></SuiteId><InfoType><![CDATA[suite_ticket]]></InfoType><TimeStamp>1789347600</TimeStamp><SuiteTicket><![CDATA[synthetic-suite-ticket-one]]></SuiteTicket></xml>`;
  await service.handleWecomInstruction(message);
  const storedTicket = credentials.get(process.env.WECOM_SUITE_ID);
  assert.ok(storedTicket && !storedTicket.suiteTicketCiphertext.includes("synthetic-suite-ticket-one"));
  assert.equal(secretStore.decryptWecomCredential(storedTicket.suiteTicketCiphertext), "synthetic-suite-ticket-one");
  await service.handleWecomInstruction(message);
  assert.equal(credentialUpdates, 0, "duplicate SuiteTicket must not rewrite encrypted state");
  await assert.rejects(service.handleWecomInstruction(message.replace(process.env.WECOM_SUITE_ID, "wrong-suite")), /WECOM_SUITE_MISMATCH/);

  await service.installAuthorization("synthetic-auth-code");
  assert.equal(enterprises.length, 1);
  assert.equal(packs.length, 1);
  assert.equal(users.length, 1);
  assert.equal(bindings.length, 1);
  let authorization = authorizations.get(key(process.env.WECOM_SUITE_ID, exchange.corpId));
  assert.equal(secretStore.decryptWecomCredential(authorization.permanentCodeCiphertext), exchange.permanentCode);
  assert.equal(authorization.enterpriseId, enterprises[0].id);
  await service.installAuthorization("synthetic-auth-code");
  assert.equal(exchangeInvocations, 1, "a retried create_auth must not exchange the same auth_code twice");

  exchange = { ...exchange, permanentCode: "synthetic-permanent-code-two", agentId: "1000004" };
  await service.installAuthorization("synthetic-reauth-code");
  authorization = authorizations.get(key(process.env.WECOM_SUITE_ID, exchange.corpId));
  assert.equal(enterprises.length, 1, "reauthorization must reuse the existing Enterprise");
  assert.equal(exchangeInvocations, 2);
  assert.equal(secretStore.decryptWecomCredential(authorization.permanentCodeCiphertext), exchange.permanentCode);

  const changeMessage = `<xml><SuiteId><![CDATA[${process.env.WECOM_SUITE_ID}]]></SuiteId><InfoType><![CDATA[change_auth]]></InfoType><AuthCorpId><![CDATA[${exchange.corpId}]]></AuthCorpId></xml>`;
  await service.handleWecomInstruction(changeMessage);
  assert.equal(authorizations.get(key(process.env.WECOM_SUITE_ID, exchange.corpId)).agentId, "1000003");
  const cancelMessage = changeMessage.replace("change_auth", "cancel_auth");
  await service.handleWecomInstruction(cancelMessage);
  authorization = authorizations.get(key(process.env.WECOM_SUITE_ID, exchange.corpId));
  assert.equal(authorization.authorizationStatus, "cancelled");
  assert.ok(authorization.cancelledAt instanceof Date);
  assert.equal(enterprises.length, 1);

  let oauthAuthorization = { enterpriseId: "oauth-enterprise", authorizationStatus: "active", cancelledAt: null };
  let oauthBinding = { enterpriseId: "oauth-enterprise", user: { enterpriseId: "oauth-enterprise", enabled: true, email: "oauth-user@example.invalid" } };
  const oauthRoute = loadTypescriptModule(path.join(root, "app/api/wecom/oauth/callback/route.ts"), {
    "@/lib/prisma": { prisma: {
      wecomAuthorization: { findUnique: async () => oauthAuthorization },
      wecomEmployeeBinding: { findUnique: async () => oauthBinding }
    } },
    "@/lib/auth/session": { createMarketClawSession: async () => "synthetic-signed-session", MARKETCLAW_SESSION_COOKIE: "marketclaw_v1_session", MARKETCLAW_SESSION_MAX_AGE_SECONDS: 28_800 },
    "@/lib/wecom/configuration": { thirdPartyConfiguration: () => ({ suiteId: process.env.WECOM_SUITE_ID, appOrigin: process.env.WECOM_APP_ORIGIN }) },
    "@/lib/wecom/provider-client": { getTrustedEmployeeIdentity: async () => ({ corpId: "oauth-corp", userId: "oauth-user" }) },
    "@/lib/wecom/browser-state": { verifyWecomBrowserState: () => true, WECOM_OAUTH_STATE_COOKIE: "marketclaw_wecom_oauth_state" }
  });
  const oauthRequest = cookie => ({ nextUrl: new URL("https://market.zhengmu.cn/api/wecom/oauth/callback?code=trusted-code&state=trusted-state"), cookies: { get: () => cookie ? { value: cookie } : undefined } });
  const oauthSuccess = await oauthRoute.GET(oauthRequest("trusted-state"));
  assert.equal(oauthSuccess.status, 302);
  assert.equal(oauthSuccess.headers.get("location"), "https://market.zhengmu.cn/wecom-sidebar/customer-sandbox");
  assert.match(oauthSuccess.headers.get("set-cookie") || "", /marketclaw_v1_session=synthetic-signed-session/);
  oauthBinding = null;
  const unbound = await oauthRoute.GET(oauthRequest("trusted-state"));
  assert.match(unbound.headers.get("location"), /code=UNBOUND_EMPLOYEE/);
  oauthBinding = { enterpriseId: "other-enterprise", user: { enterpriseId: "other-enterprise", enabled: true, email: "other@example.invalid" } };
  const crossTenant = await oauthRoute.GET(oauthRequest("trusted-state"));
  assert.match(crossTenant.headers.get("location"), /code=UNBOUND_EMPLOYEE/);
  oauthAuthorization = { enterpriseId: "oauth-enterprise", authorizationStatus: "cancelled", cancelledAt: new Date() };
  const cancelledOauth = await oauthRoute.GET(oauthRequest("trusted-state"));
  assert.match(cancelledOauth.headers.get("location"), /code=UNAUTHORIZED_ENTERPRISE/);

  const providerCredential = { suiteTicketCiphertext: secretStore.encryptWecomCredential("provider-ticket") };
  const providerPrisma = { wecomSuiteCredential: { findUnique: async () => providerCredential } };
  const provider = loadTypescriptModule(path.join(root, "lib/wecom/provider-client.ts"), { "@/lib/prisma": { prisma: providerPrisma } });
  let suiteCalls = 0;
  let exchangeCalls = 0;
  const fetcher = async (url, init) => {
    if (String(url).includes("get_suite_token")) {
      suiteCalls += 1;
      const body = JSON.parse(init.body);
      assert.equal(body.suite_ticket, "provider-ticket");
      assert.equal(body.suite_secret, process.env.WECOM_SUITE_SECRET);
      return new Response(JSON.stringify({ errcode: 0, suite_access_token: "synthetic-suite-access-token", expires_in: 7200 }), { status: 200 });
    }
    if (String(url).includes("get_permanent_code")) {
      exchangeCalls += 1;
      assert.match(String(url), /\/cgi-bin\/service\/v2\/get_permanent_code\?/);
      assert.equal(JSON.parse(init.body).auth_code, "auth-code-provider-test");
      return new Response(JSON.stringify({ errcode: 0, permanent_code: "provider-permanent", auth_corp_info: { corpid: "provider-corp", corp_name: "Provider Corp" }, auth_info: { agent: [{ agentid: 77 }] }, auth_user_info: { userid: "provider-user" } }), { status: 200 });
    }
    throw new Error("unexpected provider URL");
  };
  provider.clearWecomProviderCaches();
  const concurrentTokens = await Promise.all([provider.getSuiteAccessToken(fetcher), provider.getSuiteAccessToken(fetcher)]);
  assert.deepEqual(concurrentTokens, ["synthetic-suite-access-token", "synthetic-suite-access-token"]);
  assert.equal(suiteCalls, 1, "concurrent refresh must collapse to one provider request");
  const providerExchange = await provider.exchangePermanentCode("auth-code-provider-test", fetcher);
  assert.equal(providerExchange.corpId, "provider-corp");
  assert.equal(providerExchange.agentId, "77");
  assert.equal(exchangeCalls, 1);
  assert.match(source("lib/wecom/provider-client.ts"), /\/cgi-bin\/service\/v2\/get_auth_info/);
  assert.match(source("lib/wecom/provider-client.ts"), /\/cgi-bin\/service\/auth\/getuserinfo3rd/);

  const schema = source("prisma/schema.prisma");
  const oauth = source("app/api/wecom/oauth/callback/route.ts");
  const context = source("app/api/channel/wecom-context/route.ts");
  const sdk = source("components/wecom-channel-adapter.tsx");
  const customerCreate = source("app/api/customers/route.ts");
  const adminBinding = source("app/api/admin/wecom-bindings/route.ts");
  const combined = [source("lib/wecom/provider-client.ts"), source("lib/wecom/authorization-service.ts"), oauth, context, sdk].join("\n");
  assert.match(schema, /@@id\(\[suiteId, corpId\]\)/);
  assert.match(schema, /@@unique\(\[enterpriseId, wecomExternalUserId\]\)/);
  assert.match(oauth, /getTrustedEmployeeIdentity\(code\)/);
  assert.match(oauth, /authorizationStatus !== "active"/);
  assert.match(oauth, /binding\.enterpriseId !== authorization\.enterpriseId/);
  assert.match(adminBinding, /enterpriseId: identity\.enterpriseId/);
  assert.match(context, /enterpriseId: identity\.enterpriseId, wecomExternalUserId: externalUserId/);
  assert.match(customerCreate, /enterpriseId: identity\.enterpriseId/);
  assert.match(sdk, /ww\.register/);
  assert.match(sdk, /ww\.getCurExternalContact/);
  assert.doesNotMatch(sdk, /getCurExternalChat|group_chat_tools/);
  assert.doesNotMatch(combined, /console\.(?:log|info|warn|error)\([^)]*(?:ticket|secret|token|permanent)/i);
  assert.match(sdk, /不会读取聊天原文/);
  assert.match(sdk, /人工发送/);

  if (process.env.DATABASE_URL) {
    const parsed = new URL(process.env.DATABASE_URL);
    assert.ok(["127.0.0.1", "localhost"].includes(parsed.hostname) && /test|acceptance|_qa/.test(parsed.pathname), "refuse non-test database");
    const { PrismaClient } = require("@prisma/client");
    const db = new PrismaClient();
    const suffix = randomBytes(8).toString("hex");
    const suiteId = `suite-db-${suffix}`;
    const corpId = `corp-db-${suffix}`;
    const enterpriseA = `enterprise-a-${suffix}`;
    const enterpriseB = `enterprise-b-${suffix}`;
    const userA = `user-a-${suffix}`;
    const userB = `user-b-${suffix}`;
    try {
      await db.enterprise.createMany({ data: [{ id: enterpriseA, name: "QA A" }, { id: enterpriseB, name: "QA B" }] });
      await db.user.createMany({ data: [
        { id: userA, enterpriseId: enterpriseA, name: "QA A", email: `${userA}@example.invalid`, role: "admin" },
        { id: userB, enterpriseId: enterpriseB, name: "QA B", email: `${userB}@example.invalid`, role: "sales" }
      ] });
      await db.wecomSuiteCredential.create({ data: { suiteId, suiteTicketCiphertext: "qa-ciphertext", ticketUpdatedAt: new Date() } });
      await db.wecomAuthorization.create({ data: { suiteId, corpId, enterpriseId: enterpriseA, permanentCodeCiphertext: "qa-ciphertext", authorizationStatus: "active", authorizedAt: new Date() } });
      await assert.rejects(db.wecomAuthorization.create({ data: { suiteId, corpId, enterpriseId: enterpriseB, permanentCodeCiphertext: "qa-ciphertext", authorizationStatus: "active", authorizedAt: new Date() } }));
      await assert.rejects(db.wecomEmployeeBinding.create({ data: { suiteId, corpId, enterpriseId: enterpriseA, wecomUserId: `cross-${suffix}`, userId: userB } }));
      await db.wecomEmployeeBinding.create({ data: { suiteId, corpId, enterpriseId: enterpriseA, wecomUserId: `valid-${suffix}`, userId: userA } });
    } finally {
      await db.wecomEmployeeBinding.deleteMany({ where: { suiteId } });
      await db.wecomAuthorization.deleteMany({ where: { suiteId } });
      await db.wecomSuiteCredential.deleteMany({ where: { suiteId } });
      await db.user.deleteMany({ where: { id: { in: [userA, userB] } } });
      await db.enterprise.deleteMany({ where: { id: { in: [enterpriseA, enterpriseB] } } });
      await db.$disconnect();
    }
  }

  console.log(JSON.stringify({
    suite: "WECOM_THIRD_PARTY_ACCEPTANCE",
    status: "PASS",
    tests: {
      SUITE_TICKET_RECEIVE: "PASS",
      SUITE_ACCESS_TOKEN: "PASS",
      AUTH_CODE_EXCHANGE: "PASS",
      PERMANENT_CODE_STORAGE: "PASS",
      CORP_ENTERPRISE_BINDING: "PASS",
      REAUTH_IDEMPOTENCY: "PASS",
      CANCEL_AUTH: "PASS",
      EMPLOYEE_AUTH: "PASS",
      TENANT_ISOLATION: "PASS",
      EXTERNAL_CONTACT_SCOPE: "PASS"
    }
  }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
