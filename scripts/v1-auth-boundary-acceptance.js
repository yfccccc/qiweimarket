const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const sessionModule = loadTypescriptModule(path.join(root, "lib/auth/session.ts"));
const credentialModule = loadTypescriptModule(path.join(root, "lib/auth/production-credentials.ts"));
const limiterModule = loadTypescriptModule(path.join(root, "lib/auth/login-attempt-limiter.ts"));

function base64Url(value) {
  return Buffer.from(value).toString("base64url");
}

async function main() {
  const original = {
    secret: process.env.MARKETCLAW_SESSION_SECRET,
    email: process.env.MARKETCLAW_LOGIN_EMAIL,
    hash: process.env.MARKETCLAW_LOGIN_PASSWORD_HASH
  };
  const syntheticPassword = "synthetic-only-password";
  const syntheticSalt = crypto.randomBytes(16);
  const iterations = 210000;
  const hash = crypto.pbkdf2Sync(syntheticPassword, syntheticSalt, iterations, 32, "sha256");
  process.env.MARKETCLAW_SESSION_SECRET = "synthetic-session-secret-32-characters-minimum";
  process.env.MARKETCLAW_LOGIN_EMAIL = "release-gate@example.invalid";
  process.env.MARKETCLAW_LOGIN_PASSWORD_HASH = `pbkdf2-sha256$${iterations}$${base64Url(syntheticSalt)}$${base64Url(hash)}`;
  try {
    const now = Date.now();
    const token = await sessionModule.createMarketClawSession("release-gate@example.invalid", now);
    const verified = await sessionModule.verifyMarketClawSession(token, now + 1000);
    assert.equal(verified.email, "release-gate@example.invalid");
    const [payload, signature] = token.split(".");
    const tamperedPayload = `${payload[0] === "A" ? "B" : "A"}${payload.slice(1)}`;
    assert.equal(await sessionModule.verifyMarketClawSession(`${tamperedPayload}.${signature}`, now + 1000), null);
    assert.equal(await sessionModule.verifyMarketClawSession(token, now + sessionModule.MARKETCLAW_SESSION_MAX_AGE_SECONDS * 1000 + 1), null);
    assert.equal(await credentialModule.verifyProductionCredentials("release-gate@example.invalid", syntheticPassword), "release-gate@example.invalid");
    assert.equal(await credentialModule.verifyProductionCredentials("release-gate@example.invalid", "incorrect"), null);
    const userPasswordHash = await credentialModule.hashUserPassword("independent-user-password");
    assert.equal(await credentialModule.verifyUserPassword("independent-user-password", userPasswordHash), true);
    assert.equal(await credentialModule.verifyUserPassword("incorrect", userPasswordHash), false);
    assert.equal(await credentialModule.verifyUserPassword("independent-user-password", "plaintext"), false);

    const limiter = new limiterModule.LoginAttemptLimiter();
    const start = 1_700_000_000_000;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal(limiter.check("203.0.113.10", "release-gate@example.invalid", start + attempt).allowed, true);
      limiter.recordFailure("203.0.113.10", "release-gate@example.invalid", start + attempt);
    }
    const blocked = limiter.check("203.0.113.10", "release-gate@example.invalid", start + 10);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
    assert.equal(limiter.check("203.0.113.11", "release-gate@example.invalid", start + 10).allowed, true);
    assert.equal(limiter.check("203.0.113.10", "release-gate@example.invalid", start + 15 * 60 * 1000 + 10).allowed, true);

    const loginRoute = fs.readFileSync(path.join(root, "app/api/auth/login/route.ts"), "utf8");
    assert.match(loginRoute, /MAXIMUM_LOGIN_BODY_BYTES/);
    assert.match(loginRoute, /request\.body\.getReader\(\)/);
    assert.match(loginRoute, /productionLoginAttemptLimiter\.check/);
    assert.match(loginRoute, /productionLoginAttemptLimiter\.recordFailure/);
    assert.match(loginRoute, /Retry-After/);
    assert.match(loginRoute, /passwordHash: true/);
    assert.match(loginRoute, /verifyUserPassword/);

    const proxy = fs.readFileSync(path.join(root, "proxy.ts"), "utf8");
    assert.match(proxy, /"\/api\/wecom\/events"/);
    assert.match(proxy, /"\/api\/wecom\/command"/);
    assert.doesNotMatch(proxy, /startsWith\("\/api\/wecom\//);
    assert.match(proxy, /process\.env\.NODE_ENV === "production"/);
    assert.match(proxy, /process\.env\.AUTH_MODE !== "required"/);

    console.log(JSON.stringify({
      status: "V1_AUTH_BOUNDARY_PASS",
      signedSession: "PASS",
      tamperRejected: true,
      expiryRejected: true,
      passwordHashVerification: "PASS",
      independentUserPasswordHash: "PASS",
      bruteForceLimit: "PASS",
      addressIsolation: "PASS",
      lockExpiry: "PASS",
      boundedLoginBody: "PASS",
      limiterRouteIntegration: "PASS",
      exactWecomPublicPaths: "PASS",
      wildcardWecomPublicPath: false,
      secretValueEmitted: false
    }, null, 2));
  } finally {
    if (original.secret === undefined) delete process.env.MARKETCLAW_SESSION_SECRET; else process.env.MARKETCLAW_SESSION_SECRET = original.secret;
    if (original.email === undefined) delete process.env.MARKETCLAW_LOGIN_EMAIL; else process.env.MARKETCLAW_LOGIN_EMAIL = original.email;
    if (original.hash === undefined) delete process.env.MARKETCLAW_LOGIN_PASSWORD_HASH; else process.env.MARKETCLAW_LOGIN_PASSWORD_HASH = original.hash;
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
