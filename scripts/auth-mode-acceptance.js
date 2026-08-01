const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const start = path.join(__dirname, "start.js");
const rejected = spawnSync(process.execPath, [start], {
  env: { ...process.env, NODE_ENV: "production", AUTH_MODE: "disabled" },
  encoding: "utf8"
});

assert.notEqual(rejected.status, 0);
assert.match(rejected.stderr, /forbidden in production/);

const rejectedFromLocalEnv = spawnSync(process.execPath, [start], {
  cwd: path.join(__dirname, ".."),
  env: { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== "AUTH_MODE")), NODE_ENV: "production" },
  encoding: "utf8"
});
assert.notEqual(rejectedFromLocalEnv.status, 0);
assert.match(rejectedFromLocalEnv.stderr, /forbidden in production/);

const source = require("node:fs").readFileSync(path.join(__dirname, "..", "lib", "auth-mode.ts"), "utf8");
assert.match(source, /AUTH_MODE === "disabled"/);
assert.match(source, /NODE_ENV === "production"/);
assert.match(source, /sales@marketclaw\.local/);
assert.match(source, /mode !== "disabled"/);

console.log(JSON.stringify({
  localAuthBypassExplicit: "PASS",
  productionAuthBypassRejected: "PASS",
  localEnvProductionBypassRejected: "PASS",
  productionDefaultAuthenticationRequired: "PASS",
  existingDevelopmentIdentityReused: "PASS"
}, null, 2));
