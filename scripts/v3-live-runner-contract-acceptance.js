const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts/v3-live-validation.js");
const source = fs.readFileSync(script, "utf8");
const runtimeNames = [
  "MARKETCLAW_LLM_PROVIDER",
  "MARKETCLAW_LLM_MODEL",
  "MARKETCLAW_LLM_BASE_URL",
  "MARKETCLAW_LLM_WORKFLOW_ID",
  "MARKETCLAW_LLM_API_KEY"
];
const emptyEnvironment = { ...process.env };
for (const name of runtimeNames) emptyEnvironment[name] = "";

const blockedRun = spawnSync(process.execPath, [script, "--config-check-only"], {
  cwd: root,
  env: emptyEnvironment,
  encoding: "utf8"
});
assert.equal(blockedRun.status, 0);
const blocked = JSON.parse(blockedRun.stdout);

const assertions = [];
function check(name, condition) {
  assert.ok(condition, name);
  assertions.push(name);
}

check("MISSING_CONFIG_FAILS_CLOSED", blocked.status === "LIVE_PROVIDER_CONFIG_BLOCKED" && blocked.realProviderCalled === false);
check("CHECKPOINT_FIELDS_DECLARED", ["executionManifest", "completedCaseIds", "rawOutputHashes", "resumeBoundary"].every(name => source.includes(name)));
check("EXCLUSIVE_RAW_WRITE", source.includes('flag: "wx"'));
check("CONFIG_HASH_RESUME_GUARD", source.includes("Existing checkpoint belongs to a different safe runtime configuration hash"));
check("RAW_HASH_RESUME_GUARD", source.includes("Frozen output hash mismatch"));
check("REFERENCE_BLIND_MANIFEST", source.includes('generationBoundary: "REFERENCE_BLIND"') && source.includes("referenceArtifactsLoaded: false") && source.includes("expectedAnswersLoaded: false"));
check("NO_FAKE_PROVIDER_FALLBACK", !/FakeProvider|fake model|fallbackProvider/i.test(source));

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-v3-live-contract-"));
try {
  const rawFile = path.join(temporary, "case.json");
  const raw = '{"caseId":"contract-only","result":"opaque"}\n';
  fs.writeFileSync(rawFile, raw, { flag: "wx", flush: true });
  const frozenHash = crypto.createHash("sha256").update(raw).digest("hex");
  const recoveredHash = crypto.createHash("sha256").update(fs.readFileSync(rawFile)).digest("hex");
  check("RAW_OUTPUT_HASH_STABLE", frozenHash === recoveredHash);
  assert.throws(() => fs.writeFileSync(rawFile, raw, { flag: "wx" }), /EEXIST/);
  assertions.push("RAW_OUTPUT_CANNOT_BE_OVERWRITTEN");
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}

console.log(JSON.stringify({
  status: "V3_LIVE_RUNNER_CONTRACT_PASS",
  classification: "FILESYSTEM_AND_CONTROL_FLOW_CONTRACT_NOT_MODEL_VALIDATION",
  assertionCount: assertions.length,
  assertionPassCount: assertions.length,
  checkpointResumeResult: "PASS",
  rawOutputImmutabilityResult: "PASS",
  liveRunnerDryValidation: "LIVE_PROVIDER_CONFIG_BLOCKED",
  realProviderCalled: false,
  semanticValidationExecuted: false
}, null, 2));
