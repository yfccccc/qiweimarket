const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const { createReleaseIdentity } = loadTypescriptModule(path.join(__dirname, "..", "lib", "release-identity.ts"));
const commit = "0123456789abcdef0123456789abcdef01234567";
const identity = createReleaseIdentity({
  MARKETCLAW_BUILD_COMMIT: commit,
  MARKETCLAW_RELEASE_TAG: "v1.0.0-rc6"
});

assert.deepEqual(identity, {
  service: "marketclaw",
  commit,
  buildId: "0123456789ab",
  releaseTag: "v1.0.0-rc6",
  source: "release-artifact"
});
assert.equal(createReleaseIdentity({ MARKETCLAW_BUILD_COMMIT: "local", MARKETCLAW_RELEASE_TAG: "v1.0.0-rc6" }), null);
assert.equal(createReleaseIdentity({ MARKETCLAW_BUILD_COMMIT: commit, MARKETCLAW_RELEASE_TAG: "latest" }), null);
assert.equal(createReleaseIdentity({ MARKETCLAW_BUILD_COMMIT: commit }), null);
assert.equal(createReleaseIdentity({ MARKETCLAW_RELEASE_TAG: "v1.0.0-rc6" }), null);

console.log("buildInfoAcceptance=PASS failClosed=true buildIdPrefixLength=12");
