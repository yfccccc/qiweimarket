const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const { createReleaseIdentity } = loadTypescriptModule(path.join(__dirname, "..", "lib", "release-identity.ts"));
const commit = "0123456789abcdef0123456789abcdef01234567";
const identity = createReleaseIdentity({
  MARKETCLAW_BUILD_COMMIT: commit,
  MARKETCLAW_RELEASE_TAG: "v1.0.0-rc8"
});

assert.deepEqual(identity, {
  service: "marketclaw",
  commit,
  buildId: "0123456789ab",
  releaseTag: "v1.0.0-rc8",
  source: "release-artifact"
});
assert.equal(createReleaseIdentity({ MARKETCLAW_BUILD_COMMIT: "local", MARKETCLAW_RELEASE_TAG: "v1.0.0-rc8" }), null);
assert.equal(createReleaseIdentity({ MARKETCLAW_BUILD_COMMIT: commit, MARKETCLAW_RELEASE_TAG: "latest" }), null);
assert.equal(createReleaseIdentity({ MARKETCLAW_BUILD_COMMIT: commit }), null);
assert.equal(createReleaseIdentity({ MARKETCLAW_RELEASE_TAG: "v1.0.0-rc8" }), null);

const proxySource = fs.readFileSync(path.join(__dirname, "..", "proxy.ts"), "utf8");
assert.match(proxySource, /"\/api\/health"/, "health must be the exact minimal public probe path");
assert.doesNotMatch(proxySource, /"\/api\/build-info"/, "build-info must require an authenticated session");
const identitySource = fs.readFileSync(path.join(__dirname, "..", "lib", "release-identity.ts"), "utf8");
assert.doesNotMatch(identitySource, /createReleaseIdentity\(process\.env\)/, "release identity must use explicit build-time properties");
assert.match(identitySource, /MARKETCLAW_BUILD_COMMIT: process\.env\.MARKETCLAW_BUILD_COMMIT/);
assert.match(identitySource, /MARKETCLAW_RELEASE_TAG: process\.env\.MARKETCLAW_RELEASE_TAG/);

console.log("buildInfoAcceptance=PASS failClosed=true buildIdPrefixLength=12 healthPublic=true buildInfoProtected=true");
