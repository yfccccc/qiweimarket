const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { NextRequest } = require("next/server");
const { loadTypescriptModule } = require("./typescript-module-loader");

process.env.NODE_ENV = "production";
process.env.MARKETCLAW_SESSION_SECRET = randomBytes(48).toString("base64url");
const root = path.resolve(__dirname, "..");
const suiteId = "suite-synthetic";
const corpId = "corp-synthetic";
const appOrigin = "https://test.marketclaw.invalid";
let configuredOrigin = appOrigin, identityTenant = "tenant-a";
let db, calls, sessionReply, exchangeCorp, failCommit, failExchange, authorized, redeemed;
const match = (row, where) => Object.entries(where).every(([key, expected]) => {
  if (expected && typeof expected === "object" && !(expected instanceof Date)) {
    return (!expected.in || expected.in.includes(row[key])) && (!expected.gt || row[key] > expected.gt)
      && (!expected.startsWith || (typeof row[key] === "string" && row[key].startsWith(expected.startsWith)));
  }
  return row[key] === expected;
});
function store(table, key) {
  return {
    findFirst: async ({ where }) => db[table].find(row => match(row, where)) || null,
    findUnique: async ({ where }) => db[table].find(row => match(row, where)) || null,
    findUniqueOrThrow: async ({ where }) => { const row = db[table].find(row => match(row, where)); assert.ok(row); return row; },
    create: async ({ data }) => {
      const row = { claimedAuthCodeHash: null, claimedAt: null, consumedAt: null, outcome: null, ...data };
      db[table].push(row); return row;
    },
    upsert: async ({ where, create }) => {
      let row = db[table].find(row => match(row, where));
      if (!row) { row = { ...create }; db[table].push(row); } return row;
    },
    update: async ({ where, data }) => {
      if (failCommit && data.status === "completed") throw new Error("SYNTHETIC_COMMIT_FAILURE");
      const row = db[table].find(row => match(row, where)); assert.ok(row); Object.assign(row, data); return row;
    },
    updateMany: async ({ where, data }) => {
      const rows = db[table].filter(row => match(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length };
    }
  };
}
const forbiddenWrite = async () => { throw new Error("UNEXPECTED_BUSINESS_DATA_WRITE"); };
const authorizationStore = {
  findUnique: async ({ where }) => db.authorizations.find(row => match(row, where.suiteId_corpId)) || null,
  findMany: async ({ where, take }) => db.authorizations.filter(row => match(row, where)).slice(0, take),
  update: async ({ where, data }) => {
    const row = db.authorizations.find(row => match(row, where.suiteId_corpId)); assert.ok(row); Object.assign(row, data); return row;
  },
  updateMany: async ({ where, data }) => {
    const rows = db.authorizations.filter(row => match(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length };
  },
  create: forbiddenWrite
};
const prisma = {
  wecomSuiteCredential: { findUnique: async () => ({ suiteTicketCiphertext: "encrypted-ticket" }) },
  wecomAuthorization: authorizationStore,
  wecomAuthorizationAttempt: store("attempts"),
  wecomAuthorizationNotification: store("notifications"),
  wecomTenantBindingIntent: store("intents"),
  enterprise: { findUnique: async ({ where }) => db.enterprises.find(row => row.id === where.id), create: forbiddenWrite },
  user: { create: forbiddenWrite }, wecomEmployeeBinding: { create: forbiddenWrite },
  businessPack: { create: forbiddenWrite, findFirst: async () => ({ id: "existing-pack" }) },
  $queryRaw: async () => [],
  $transaction: async callback => {
    const before = structuredClone(db);
    try { return await callback(prisma); } catch (error) { db = before; throw error; }
  }
};
class AuthenticationRequiredError extends Error {}
const overrides = {
  "@/lib/prisma": { prisma },
  "@/lib/wecom/configuration": { configuredSuiteId: () => suiteId, thirdPartyConfiguration: () => ({ suiteId, suiteSecret: "synthetic", appOrigin: configuredOrigin }) },
  "@/lib/wecom/secret-store": { encryptWecomCredential: value => `encrypted:${value}`, decryptWecomCredential: value => value.replace(/^encrypted:/, "") },
  "@/lib/auth-mode": { AuthenticationRequiredError, requirePlatformImpersonationIdentity: async () => {
    if (!authorized) throw new AuthenticationRequiredError();
    return { identitySource: "platform_impersonation", enterpriseId: identityTenant, platformAdminId: "admin-a", impersonationId: "impersonation-a" };
  } }
};
const load = file => loadTypescriptModule(path.join(root, file), overrides);
const provider = load("lib/wecom/provider-client.ts");
const states = load("lib/wecom/browser-state.ts");
const service = load("lib/wecom/authorization-service.ts");
const entry = load("app/api/admin/wecom/connect/route.ts");
const publicEntry = load("app/api/wecom/install/route.ts");
const callback = load("app/api/wecom/install/callback/route.ts");
global.fetch = async (url, options = {}) => {
  const pathname = new URL(url).pathname;
  const body = options.body ? JSON.parse(options.body) : null;
  calls.push({ pathname, body });
  if (pathname.endsWith("get_suite_token")) return Response.json({ suite_access_token: "synthetic-token", expires_in: 7200 });
  if (pathname.endsWith("get_pre_auth_code")) return Response.json({ errcode: 0, pre_auth_code: "synthetic-preauth" });
  if (pathname.endsWith("set_session_info")) return Response.json(sessionReply);
  if (pathname.endsWith("get_permanent_code")) {
    if (redeemed.has(body.auth_code)) return Response.json({ errcode: 40029 });
    if (failExchange) return Response.json({ errcode: 40029 });
    redeemed.add(body.auth_code);
    return Response.json({ errcode: 0, permanent_code: "synthetic-new-code", auth_corp_info: { corpid: exchangeCorp, corp_name: "Synthetic" }, auth_info: { agent: [{ agentid: 1 }] } });
  }
  if (pathname.endsWith("get_auth_info")) return Response.json({ errcode: 0, auth_info: { agent: [{ agentid: 2 }] } });
  throw new Error("UNEXPECTED_PROVIDER_CALL");
};
test.beforeEach(() => {
  db = {
    authorizations: [{ suiteId, corpId, enterpriseId: "tenant-a", permanentCodeCiphertext: "encrypted:old", authorizationStatus: "active", cancelledAt: null }],
    enterprises: [{ id: "tenant-a", enterpriseStatus: "active" }], attempts: [], notifications: [], intents: [],
    customers: Array.from({ length: 3 }, (_, id) => ({ id, enterpriseId: "tenant-a" })),
    knowledge: Array.from({ length: 30 }, (_, id) => ({ id, enterpriseId: "tenant-a" })),
    users: Array.from({ length: 4 }, (_, id) => ({ id, enterpriseId: "tenant-a" })),
    bindings: Array.from({ length: 2 }, (_, id) => ({ id, enterpriseId: "tenant-a" }))
  };
  calls = []; redeemed = new Set(); sessionReply = { errcode: 0 }; exchangeCorp = corpId; failCommit = false; failExchange = false; authorized = true;
  configuredOrigin = appOrigin; identityTenant = "tenant-a";
  provider.clearWecomProviderCaches();
});
const request = suffix => new NextRequest(`${appOrigin}${suffix}`);
async function begin() {
  const response = await entry.GET(request("/api/admin/wecom/connect?auth_type=1"));
  assert.equal(response.status, 302);
  const state = new URL(response.headers.get("location")).searchParams.get("state");
  return { response, state };
}
function callbackRequest(state, cookie = state, code = "synthetic-code") {
  return new NextRequest(`${appOrigin}/api/wecom/install/callback?auth_code=${code}&state=${encodeURIComponent(state)}`, {
    headers: { cookie: `${states.WECOM_INSTALL_STATE_COOKIE}=${cookie}` }
  });
}
const businessData = () => JSON.stringify([db.enterprises, db.customers, db.knowledge, db.users, db.bindings]);

test("test browser entry sets official session mode before redirect and pairs host-only secure cookie", async () => {
  const redirect = await publicEntry.GET(request("/api/wecom/install?auth_type=1"));
  assert.equal(redirect.headers.get("location"), `${appOrigin}/api/admin/wecom/connect?auth_type=1`);
  assert.equal(calls.length, 0);
  const { response, state } = await begin();
  assert.deepEqual(calls.at(-1).body, { pre_auth_code: "synthetic-preauth", session_info: { auth_type: 1 } });
  const cookie = response.headers.get("set-cookie");
  for (const part of [state, "Path=/api/wecom/install/callback", "Max-Age=600", "Secure", "HttpOnly", "SameSite=lax"]) assert.ok(cookie.includes(part));
  assert.doesNotMatch(cookie, /Domain=/i);
  assert.deepEqual(states.verifiedWecomTestInstallBinding(state), { suiteId, corpId });
});
test("nonzero or missing session acknowledgement stops before intent, cookie and redirect", async () => {
  for (const reply of [{ errcode: 48002 }, {}, { errcode: "0" }]) {
    sessionReply = reply;
    const result = await entry.GET(request("/api/admin/wecom/connect?auth_type=1"));
    assert.equal(result.status, 503); assert.equal(result.headers.get("location"), null);
    assert.equal(result.headers.get("set-cookie"), null); assert.equal(db.intents.length, 0);
  }
});
test("formal entries retain their existing mode, while unsupported modes and unauthorized test entry stop", async () => {
  assert.equal((await entry.GET(request("/api/admin/wecom/connect"))).status, 302);
  assert.equal((await publicEntry.GET(request("/api/wecom/install"))).status, 302);
  assert.equal((await entry.GET(request("/api/admin/wecom/connect?auth_type=0"))).status, 302);
  assert.equal((await publicEntry.GET(request("/api/wecom/install?auth_type=0"))).status, 302);
  assert.ok(!calls.some(call => call.pathname.endsWith("set_session_info")));
  assert.equal((await entry.GET(request("/api/admin/wecom/connect?auth_type=2"))).status, 503);
  authorized = false;
  assert.equal((await entry.GET(request("/api/admin/wecom/connect?auth_type=1"))).status, 401);
});
test("absent/ambiguous active installation cannot start test reauthorization", async () => {
  db.authorizations.push({ ...db.authorizations[0], corpId: "another" });
  assert.equal((await entry.GET(request("/api/admin/wecom/connect?auth_type=1"))).status, 503);
  db.authorizations = [];
  assert.equal((await entry.GET(request("/api/admin/wecom/connect?auth_type=1"))).status, 503);
  assert.equal(calls.length, 0);
});

test("internal proxy origin and forged headers cannot select callback or enterprise", async () => {
  for (const base of [appOrigin, "http://localhost:3000", "https://localhost:3000", "https://attacker.invalid"]) {
    const response = await entry.GET(new NextRequest(`${base}/api/admin/wecom/connect?auth_type=1&enterpriseId=tenant-b&corpId=corp-b`, {
      headers: { host: "attacker.invalid", "x-forwarded-host": "attacker.invalid", "x-forwarded-proto": "http", origin: "https://attacker.invalid" }
    }));
    assert.equal(response.status, 302);
    const url = new URL(response.headers.get("location"));
    assert.equal(url.origin, "https://open.work.weixin.qq.com");
    assert.equal(url.searchParams.get("redirect_uri"), `${appOrigin}/api/wecom/install/callback`);
    const state = url.searchParams.get("state");
    assert.ok(state.startsWith("test_install."));
    assert.deepEqual(states.verifiedWecomTestInstallBinding(state), { suiteId, corpId });
    assert.equal(db.intents.at(-1).outcome, "test_pending");
    assert.equal(db.intents.at(-1).enterpriseId, "tenant-a");
    // A cookie from a direct/other host is not available at the configured callback.
    assert.match((await callback.GET(callbackRequest(state, ""))).headers.get("location"), /INVALID_INSTALL/);
  }
  assert.equal(db.attempts.length, 0);
});

test("forged headers cannot grant platform identity or access another enterprise installation", async () => {
  const req = new NextRequest("http://localhost:3000/api/admin/wecom/connect?auth_type=1&enterpriseId=tenant-a", {
    headers: { host: "test.marketclaw.invalid", "x-forwarded-host": "test.marketclaw.invalid", "x-forwarded-proto": "https" }
  });
  authorized = false;
  assert.equal((await entry.GET(req)).status, 401);
  authorized = true; identityTenant = "tenant-b";
  assert.equal((await entry.GET(req)).status, 503);
  assert.equal(calls.length, 0); assert.equal(db.intents.length, 0);
});

test("production callback configuration rejects HTTP, local/IP hosts and URL decorations before provider calls", async () => {
  for (const origin of ["http://test.marketclaw.invalid", "https://localhost", "https://127.0.0.1", "https://[::1]", "https://app.local", "https://app.internal", "https://u:p@test.marketclaw.invalid", `${appOrigin}/path`, `${appOrigin}?x=1`]) {
    configuredOrigin = origin;
    assert.equal((await entry.GET(request("/api/admin/wecom/connect?auth_type=1"))).status, 503);
  }
  assert.equal(calls.length, 0); assert.equal(db.intents.length, 0);
});

test("entry diagnostics expose only phase, safe code and completion booleans", async () => {
  const previous = console.error, logs = []; console.error = (...args) => logs.push(args);
  try {
    sessionReply = { errcode: 48002, errmsg: "synthetic-secret-must-not-be-logged" };
    assert.equal((await entry.GET(request("/api/admin/wecom/connect?auth_type=1"))).status, 503);
    assert.deepEqual(logs, [["wecom_connect_failure", { stage: "test_session", errorCode: "WECOM_48002", originValidated: true, testSessionConfigured: false, bindingIntentCreated: false }]]);
    assert.doesNotMatch(JSON.stringify(logs), /synthetic|pre_auth_code|state|cookie|token|secret/i);
  } finally { console.error = previous; }
});
test("wrong, tampered, expired and missing cookie states fail before exchange", async () => {
  const { state } = await begin();
  const expired = states.createWecomTestInstallState({ suiteId, corpId }, Date.now() - 601000);
  for (const req of [callbackRequest(state, "wrong"), callbackRequest(`${state}x`), callbackRequest(expired), callbackRequest(state, "")]) {
    assert.match((await callback.GET(req)).headers.get("location"), /INVALID_INSTALL/);
  }
  assert.equal(db.attempts.length, 0);
  assert.ok(!calls.some(call => call.pathname.endsWith("get_permanent_code")));
});
test("same suite/corp updates in place, clears the exact cookie path, preserves business data and rejects replay", async () => {
  const before = businessData();
  const { state } = await begin();
  const result = await callback.GET(callbackRequest(state));
  assert.match(result.headers.get("location"), /AUTHORIZED_EXISTING_TENANT/);
  assert.match(result.headers.get("set-cookie"), /Path=\/api\/wecom\/install\/callback/);
  assert.match(result.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal(db.authorizations.length, 1);
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:synthetic-new-code");
  assert.equal(db.authorizations[0].enterpriseId, "tenant-a"); assert.equal(businessData(), before);
  await assert.rejects(service.installAuthorization("synthetic-code", { tenantBindingState: state }), /STATE_USED/);
  assert.equal(calls.filter(call => call.pathname.endsWith("get_permanent_code")).length, 1);
});
test("wrong corp, wrong suite and changed tenant binding cannot overwrite or create authorization", async () => {
  const { state } = await begin(); const before = structuredClone(db.authorizations);
  exchangeCorp = "other-corp";
  await assert.rejects(service.installAuthorization("wrong-corp", { tenantBindingState: state }), /TARGET_MISMATCH/);
  assert.deepEqual(db.authorizations, before); assert.equal(db.enterprises.length, 1);
  const wrongSuite = states.createWecomTestInstallState({ suiteId: "other-suite", corpId });
  await assert.rejects(service.installAuthorization("wrong-suite", { tenantBindingState: wrongSuite }), /STATE_INVALID/);
  const next = await begin(); exchangeCorp = corpId;
  db.authorizations[0].enterpriseId = "other-tenant";
  await assert.rejects(service.installAuthorization("changed-binding", { tenantBindingState: next.state }), /TARGET_MISMATCH/);
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:old");
});
test("exchange failure and transaction failure preserve the valid old authorization", async () => {
  const before = structuredClone(db.authorizations); const businessBefore = businessData();
  const first = await begin(); failExchange = true;
  await assert.rejects(service.installAuthorization("exchange-failure", { tenantBindingState: first.state }), /EXCHANGE_FAILED/);
  assert.deepEqual(db.authorizations, before);
  const second = await begin(); failExchange = false; failCommit = true;
  await assert.rejects(service.installAuthorization("commit-failure", { tenantBindingState: second.state }), /COMMIT_FAILED/);
  assert.deepEqual(db.authorizations, before); assert.equal(businessData(), businessBefore);
  failCommit = false;
  await assert.rejects(notify("commit-failure"), /BROWSER_AUTHORIZATION_REQUIRED/);
  assert.deepEqual(db.authorizations, before);
});

test("expired server intent and concurrent state claims cannot exchange twice", async () => {
  const expired = await begin();
  db.intents[0].expiresAt = new Date(Date.now() - 1);
  await assert.rejects(service.installAuthorization("expired-intent", { tenantBindingState: expired.state }), /STATE_EXPIRED/);
  const next = await begin();
  const results = await Promise.allSettled([
    service.installAuthorization("concurrent", { tenantBindingState: next.state }),
    service.installAuthorization("concurrent", { tenantBindingState: next.state })
  ]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.filter(result => result.status === "rejected" && /STATE_USED/.test(result.reason.message)).length, 1);
  assert.equal(calls.filter(call => call.pathname.endsWith("get_permanent_code")).length, 1);
});

const notify = code => service.handleWecomInstruction(`<xml><SuiteId>${suiteId}</SuiteId><InfoType>create_auth</InfoType><AuthCode>${code}</AuthCode></xml>`);
function addIndependentEnterprise() {
  db.enterprises.push({ id: "tenant-b", enterpriseStatus: "active" });
  db.authorizations.push({ suiteId, corpId: "corp-b", enterpriseId: "tenant-b", permanentCodeCiphertext: "encrypted:b-old", authorizationStatus: "active", cancelledAt: null });
}
test("independent market authorization for another enterprise remains legitimate", async () => {
  await begin(); addIndependentEnterprise(); exchangeCorp = "corp-b";
  await notify("independent-market-code");
  assert.equal(db.authorizations[1].permanentCodeCiphertext, "encrypted:synthetic-new-code");
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:old");
  await notify("independent-market-code");
  assert.equal(calls.filter(call => call.pathname.endsWith("get_permanent_code")).length, 1);
});
test("unrelated notification cannot renew the protected installation; verified browser still can", async () => {
  const { state } = await begin();
  await assert.rejects(notify("unrelated-code"), /BROWSER_AUTHORIZATION_REQUIRED/);
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:old");
  const result = await callback.GET(callbackRequest(state, state, "website-code"));
  assert.match(result.headers.get("location"), /AUTHORIZED_EXISTING_TENANT/);
  db.authorizations[0].permanentCodeCiphertext = "encrypted:newer-valid-code";
  await assert.rejects(notify("unrelated-code"), /BROWSER_AUTHORIZATION_REQUIRED/);
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:newer-valid-code");
  assert.equal(calls.filter(call => call.pathname.endsWith("get_permanent_code")).length, 2);
});
test("rejected browser result cannot commit through another entry (fault injection, not claimed Tencent delivery)", async () => {
  const { state } = await begin(); addIndependentEnterprise(); exchangeCorp = "corp-b";
  await assert.rejects(service.installAuthorization("rejected-code", { tenantBindingState: state }), /TARGET_MISMATCH/);
  await assert.rejects(notify("rejected-code"), /BROWSER_AUTHORIZATION_REQUIRED/);
  assert.equal(db.authorizations[1].permanentCodeCiphertext, "encrypted:b-old");
  assert.equal(calls.filter(call => call.pathname.endsWith("get_permanent_code")).length, 1);
});
test("notification-first cannot write protected credentials; later verified browser commits staged result once", async () => {
  const { state } = await begin(); const before = businessData();
  await assert.rejects(notify("same-code"), /BROWSER_AUTHORIZATION_REQUIRED/);
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:old");
  await service.installAuthorization("same-code", { tenantBindingState: state });
  await notify("same-code");
  await assert.rejects(service.installAuthorization("same-code", { tenantBindingState: state }), /STATE_USED/);
  assert.equal(calls.filter(call => call.pathname.endsWith("get_permanent_code")).length, 1);
  assert.equal(businessData(), before);
});
test("expired/completed browser session does not lift notification protection", async () => {
  const { state } = await begin(); db.intents[0].expiresAt = new Date(Date.now() - 1);
  await assert.rejects(service.installAuthorization("expired", { tenantBindingState: state }), /STATE_EXPIRED/);
  await assert.rejects(notify("delayed"), /BROWSER_AUTHORIZATION_REQUIRED/);
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:old");
});
test("exchange finishing after session expiry cannot commit", async () => {
  const { state } = await begin();
  const fetcher = global.fetch;
  global.fetch = async (...args) => {
    const response = await fetcher(...args);
    if (new URL(args[0]).pathname.endsWith("get_permanent_code")) db.intents[0].expiresAt = new Date(Date.now() - 1);
    return response;
  };
  try { await assert.rejects(service.installAuthorization("slow-exchange", { tenantBindingState: state }), /STATE_EXPIRED/); }
  finally { global.fetch = fetcher; }
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:old");
});
test("provider rejects a second redemption and wrong suite cannot reach exchange; change_auth remains independent", async () => {
  await provider.exchangePermanentCode("one-use");
  await assert.rejects(provider.exchangePermanentCode("one-use"), error => error.code === "WECOM_40029");
  const before = calls.length;
  await assert.rejects(service.handleWecomInstruction("<xml><SuiteId>wrong</SuiteId><InfoType>create_auth</InfoType><AuthCode>other</AuthCode></xml>"), /SUITE_MISMATCH/);
  assert.equal(calls.length, before);
  await begin();
  await service.handleWecomInstruction(`<xml><SuiteId>${suiteId}</SuiteId><InfoType>change_auth</InfoType><AuthCorpId>${corpId}</AuthCorpId></xml>`);
  assert.equal(db.authorizations[0].agentId, "2");
  assert.equal(db.authorizations[0].permanentCodeCiphertext, "encrypted:old");
});

