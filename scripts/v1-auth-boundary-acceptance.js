const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const sessionModule = loadTypescriptModule(path.join(root, "lib/auth/session.ts"));
const credentialModule = loadTypescriptModule(path.join(root, "lib/auth/production-credentials.ts"));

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
    assert.equal(await sessionModule.verifyMarketClawSession(`${token.slice(0, -1)}x`, now + 1000), null);
    assert.equal(await sessionModule.verifyMarketClawSession(token, now + sessionModule.MARKETCLAW_SESSION_MAX_AGE_SECONDS * 1000 + 1), null);
    assert.equal(await credentialModule.verifyProductionCredentials("release-gate@example.invalid", syntheticPassword), "release-gate@example.invalid");
    assert.equal(await credentialModule.verifyProductionCredentials("release-gate@example.invalid", "incorrect"), null);

    const middleware = fs.readFileSync(path.join(root, "middleware.ts"), "utf8");
    assert.match(middleware, /process\.env\.NODE_ENV === "production"/);
    assert.match(middleware, /process\.env\.AUTH_MODE !== "required"/);

    console.log(JSON.stringify({
      status: "V1_AUTH_BOUNDARY_PASS",
      signedSession: "PASS",
      tamperRejected: true,
      expiryRejected: true,
      passwordHashVerification: "PASS",
      secretValueEmitted: false
    }, null, 2));
  } finally {
    if (original.secret === undefined) delete process.env.MARKETCLAW_SESSION_SECRET; else process.env.MARKETCLAW_SESSION_SECRET = original.secret;
    if (original.email === undefined) delete process.env.MARKETCLAW_LOGIN_EMAIL; else process.env.MARKETCLAW_LOGIN_EMAIL = original.email;
    if (original.hash === undefined) delete process.env.MARKETCLAW_LOGIN_PASSWORD_HASH; else process.env.MARKETCLAW_LOGIN_PASSWORD_HASH = original.hash;
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
