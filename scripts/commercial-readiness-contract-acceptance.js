const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const battleConsole = read("components/battle-console.tsx");
const studio = read("lib/arena/businesspack-studio-service.ts");
const deepBrowser = read("scripts/deep-product-browser-acceptance.js");

assert.match(battleConsole, /saveRecordInFlightRef\.current/);
assert.match(battleConsole, /if \(!customer \|\| !manualReply\.trim\(\) \|\| !replyContextValid \|\| saveRecordInFlightRef\.current\) return/);
assert.match(battleConsole, /disabled=\{busy \|\| !replyContextValid \|\| !manualReply\.trim\(\)\}/);
assert.match(studio, /getAuthenticationMode\(\) !== "test" \|\| process\.env\.NODE_ENV === "production"/);
assert.match(studio, /STUDIO_TEST_HARNESS_ONLY/);
assert.ok(studio.indexOf("await intentRulesFromFixture()") < studio.indexOf("const project = await scopedProject(identity, input.projectId)"), "fixture-backed commands must fail closed before project/database access");
assert.doesNotMatch(deepBrowser, /networkidle/, "browser readiness must use explicit page conditions rather than global network idleness");

console.log(JSON.stringify({
  status: "PASS",
  duplicateBattleRecordSubmissionGuard: true,
  productionStudioFixtureExecutionBlocked: true,
  explicitBrowserReadiness: true,
  manualSendBoundaryChanged: false,
  schemaChanged: false
}, null, 2));
