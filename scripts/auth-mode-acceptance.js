const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const start = path.join(__dirname, "start.js");
const port = process.env.AUTH_ACCEPTANCE_PORT || "3221";
const baseUrl = `http://127.0.0.1:${port}`;

function assertProductionGuards() {
  const rejectedDisabled = spawnSync(process.execPath, [start], {
    env: { ...process.env, NODE_ENV: "production", AUTH_MODE: "disabled" },
    encoding: "utf8"
  });
  assert.notEqual(rejectedDisabled.status, 0);
  assert.match(rejectedDisabled.stderr, /forbidden in production/);

  const rejectedTest = spawnSync(process.execPath, [start], {
    env: { ...process.env, NODE_ENV: "production", AUTH_MODE: "test" },
    encoding: "utf8"
  });
  assert.notEqual(rejectedTest.status, 0);
  assert.match(rejectedTest.stderr, /forbidden in production/);

  const rejectedFromLocalEnv = spawnSync(process.execPath, [start], {
    cwd: root,
    env: { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== "AUTH_MODE")), NODE_ENV: "production" },
    encoding: "utf8"
  });
  assert.notEqual(rejectedFromLocalEnv.status, 0);
  assert.match(rejectedFromLocalEnv.stderr, /forbidden in production/);
}

function assertSourceGuards() {
  const source = fs.readFileSync(path.join(root, "lib", "auth-mode.ts"), "utf8");
  assert.match(source, /AUTH_MODE === "disabled"/);
  assert.match(source, /AUTH_MODE === "test"/);
  assert.match(source, /NODE_ENV !== "production"\) return "test"/);
  assert.match(source, /NODE_ENV === "production"/);
  assert.match(source, /test-sales@marketclaw\.local/);
  assert.match(source, /test-admin@marketclaw\.local/);
  assert.match(source, /marketclaw_test_identity/);
  assert.match(source, /Administrator identity is required/);

  const route = fs.readFileSync(path.join(root, "app", "api", "auth", "test-session", "route.ts"), "utf8");
  assert.match(route, /cookies\(\)\.set/);
  assert.match(route, /cookies\(\)\.delete/);
  assert.match(route, /test-sales/);
  assert.match(route, /test-admin/);
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function startApp() {
  const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
  return spawn(process.execPath, [next, "dev", "-H", "127.0.0.1", "-p", port], {
    cwd: root,
    env: { ...process.env, AUTH_MODE: "test" },
    stdio: ["ignore", "pipe", "pipe"]
  });
}

async function waitForApp(child) {
  let last = "";
  child.stdout.on("data", chunk => { last = String(chunk).slice(-600); });
  child.stderr.on("data", chunk => { last = String(chunk).slice(-600); });
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/auth/test-session`);
      if (response.ok) return;
      last = await response.text();
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await delay(500);
  }
  throw new Error(`auth acceptance server did not become ready: ${last}`);
}

async function stopApp(child) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([new Promise(resolve => child.once("exit", resolve)), delay(3000)]);
  child.stdout?.destroy();
  child.stderr?.destroy();
}

function cookieFrom(response) {
  const setCookie = response.headers.get("set-cookie") || "";
  return setCookie.split(";")[0];
}

async function assertHttpAuthFlow() {
  const app = startApp();
  try {
    await waitForApp(app);

    const defaultSession = await fetch(`${baseUrl}/api/auth/test-session`).then(response => response.json());
    assert.equal(defaultSession.identity, "test-sales");
    assert.equal(defaultSession.role, "sales");

    const home = await fetch(baseUrl);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /MarketClaw/);

    const salesAdmin = await fetch(`${baseUrl}/api/admin`);
    assert.equal(salesAdmin.status, 403);

    const switched = await fetch(`${baseUrl}/api/auth/test-session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identity: "test-admin" })
    });
    assert.equal(switched.status, 200);
    const adminCookie = cookieFrom(switched);
    assert.match(adminCookie, /marketclaw_test_identity=test-admin/);

    const adminSession = await fetch(`${baseUrl}/api/auth/test-session`, { headers: { Cookie: adminCookie } }).then(response => response.json());
    assert.equal(adminSession.identity, "test-admin");
    assert.equal(adminSession.role, "admin");

    const adminApi = await fetch(`${baseUrl}/api/admin`, { headers: { Cookie: adminCookie } });
    assert.equal(adminApi.status, 200);

    const cleared = await fetch(`${baseUrl}/api/auth/test-session`, { method: "DELETE", headers: { Cookie: adminCookie } });
    assert.equal(cleared.status, 200);
    const clearedCookie = cookieFrom(cleared);
    assert.match(clearedCookie, /marketclaw_test_identity=/);
  } finally {
    await stopApp(app);
  }
}

async function main() {
  assertProductionGuards();
  assertSourceGuards();
  await assertHttpAuthFlow();
  console.log(JSON.stringify({
    testAuthModeImplemented: "PASS",
    testPasswordRequired: false,
    defaultTestIdentity: "test-sales",
    autoEnterLocalSales: "PASS",
    identitySwitchAvailable: "PASS",
    clearTestSessionAvailable: "PASS",
    refreshKeepsIdentity: "PASS",
    productionDisabledBypassRejected: "PASS",
    productionTestBypassRejected: "PASS",
    localEnvProductionBypassRejected: "PASS",
    productionDefaultAuthenticationRequired: "PASS",
    salesPermissionNotAdmin: "PASS",
    adminPermissionVerified: "PASS"
  }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
