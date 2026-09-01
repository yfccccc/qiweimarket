"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "../../..");
const wrapper = path.join(root, "deployment/shared-host/scripts/fixture-stage-observable.sh");
const driver = path.join(root, "deployment/shared-host/tests/fixtures/fixture-stage-fault-driver.sh");
const source = fs.readFileSync(wrapper, "utf8");
const primaryCommands = [...source.matchAll(/^run_primary (FIXTURE_[0-9]{3}_[A-Z_]+) /gm)].map(match => match[1]);
const cleanupCommands = [...source.matchAll(/^  run_command (CLEANUP_[0-9]{3}_[A-Z_]+) /gm)].map(match => match[1]);
assert.equal(primaryCommands.length, 16);
assert.equal(cleanupCommands.length, 4);
assert.doesNotMatch(source, /BASH_COMMAND/);
assert.doesNotMatch(source, /execute-cutover|server-cutover|ATOMIC_CUTOVER/i);
assert.match(source, /trap 'on_err/);
assert.match(source, /trap 'on_exit/);
assert.match(source, /mv -f "\$temporary" "\$target"/);

const bash = process.env.MARKETCLAW_TEST_BASH || (process.platform === "win32" ? "C:\\Program Files\\Git\\bin\\bash.exe" : "bash");
const toWorkspacePath = value => path.relative(root, value).replace(/\\/g, "/");
const credentials = {
  basicUser: "rc13-wrapper-test",
  basicPassword: "BasicSecret-FAULT-0000000001",
  adminEmail: "rc13-wrapper-admin@example.invalid",
  adminPassword: "AdminSecret-FAULT-0000000002",
  salesEmail: "rc13-wrapper-sales@example.invalid",
  salesPassword: "SalesSecret-FAULT-0000000003",
  otherPassword: "OtherSecret-FAULT-0000000004",
};
const input = Object.values(credentials).join("\n") + "\n";

function allFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? allFiles(target) : entry.isFile() ? [target] : [];
  });
}

function secretHits(directory) {
  const secrets = [credentials.basicPassword, credentials.adminPassword, credentials.salesPassword, credentials.otherPassword];
  let hits = 0;
  for (const file of allFiles(directory)) {
    const text = fs.readFileSync(file, "utf8");
    for (const secret of secrets) if (text.includes(secret)) hits += 1;
    if (/(?:password|token|api[_-]?key|authorization)\s*[:=]\s*[A-Za-z0-9+/_=-]{12,}/i.test(text)) hits += 1;
    if (/postgres(?:ql)?:\/\/[^\s]+/i.test(text)) hits += 1;
  }
  return hits;
}

function baseEnv(caseRoot, overrides = {}) {
  return {
    ...process.env,
    MARKETCLAW_CHANGE_RUN_ID: `isolated-${path.basename(caseRoot)}`,
    MARKETCLAW_CHANGE_WINDOW_ID: `isolated-${path.basename(caseRoot)}`,
    MARKETCLAW_CHANGE_EVIDENCE_DIR: toWorkspacePath(path.join(caseRoot, "evidence")),
    MARKETCLAW_FIXTURE_MODE: "LOCAL_TEST",
    MARKETCLAW_FIXTURE_COMMAND_DRIVER: toWorkspacePath(driver),
    MARKETCLAW_FAULT_DRIVER_ROOT: toWorkspacePath(path.join(caseRoot, "driver")),
    MARKETCLAW_FIXTURE_RUNTIME_DIR: toWorkspacePath(path.join(caseRoot, "runtime")),
    MARKETCLAW_FIXTURE_CANDIDATE_CONTAINER: "isolated-candidate",
    MARKETCLAW_FIXTURE_TARGET: "/tmp/isolated-fixture.js",
    MARKETCLAW_FIXTURE_HTPASSWD: toWorkspacePath(path.join(caseRoot, "htpasswd")),
    MARKETCLAW_FIXTURE_SUFFIX: "isolated-fixture",
    MARKETCLAW_FIXTURE_HEALTH_URL: "http://127.0.0.1:9/api/health",
    ...overrides,
  };
}

function run(caseRoot, mode, overrides = {}, suppliedInput = input) {
  fs.mkdirSync(caseRoot, { recursive: true });
  fs.writeFileSync(path.join(caseRoot, "htpasswd"), "existing:$apr1$synthetic\n");
  return spawnSync(bash, ["--login", toWorkspacePath(wrapper), mode], {
    cwd: root,
    encoding: "utf8",
    input: suppliedInput,
    env: baseEnv(caseRoot, overrides),
  });
}

function record(caseRoot, commandId) {
  return JSON.parse(fs.readFileSync(path.join(caseRoot, "evidence", "commands", `${commandId}.json`), "utf8"));
}

function expectedLine(commandId) {
  const lines = source.split(/\r?\n/);
  const prefix = commandId.startsWith("CLEANUP_") ? `run_command ${commandId} ` : `run_primary ${commandId} `;
  const index = lines.findIndex(line => line.includes(prefix));
  assert.notEqual(index, -1);
  return index + 1;
}

function injectedExit(commandId, index) {
  const exact = {
    FIXTURE_001_VALIDATE_CONTRACT: 127,
    FIXTURE_006_BACKUP_AUTH_FILE: 74,
    FIXTURE_012_SET_FIXTURE_PERMISSION: 77,
    FIXTURE_014_VALIDATE_SETUP_JSON: 65,
    FIXTURE_010_NETWORK_HEALTH_PROBE: 7,
    FIXTURE_013_SETUP_FIXTURE: 42,
  };
  return exact[commandId] || 50 + index;
}

const temporary = fs.mkdtempSync(path.join(root, ".tmp-fixture-observable-"));
let faultInjectionPassCount = 0;
try {
  for (const [index, commandId] of primaryCommands.entries()) {
    const caseRoot = path.join(temporary, `primary-${String(index + 1).padStart(2, "0")}`);
    const mode = index === 0 ? "command-not-found" : "nonzero";
    const exitCode = injectedExit(commandId, index);
    const result = run(caseRoot, "stage", {
      MARKETCLAW_INJECT_PRIMARY_ID: commandId,
      MARKETCLAW_INJECT_EXIT_CODE: String(exitCode),
      MARKETCLAW_INJECT_MODE: mode,
    });
    assert.equal(result.status, exitCode, `${commandId}\n${result.stdout}\n${result.stderr}`);
    const failed = record(caseRoot, commandId);
    assert.equal(failed.stage_id, "SYNTHETIC_FIXTURE_STAGING");
    assert.equal(failed.command_id, commandId);
    assert.equal(failed.line_number, expectedLine(commandId));
    assert.equal(failed.exit_code, exitCode);
    assert.equal(failed.result, "FAIL");
    assert.ok(failed.started_at);
    assert.ok(failed.completed_at);
    assert.deepEqual(failed.pipeline_exit_codes, [exitCode, 0]);
    assert.match(failed.stderr_sha256, /^[a-f0-9]{64}$/);
    const later = primaryCommands.slice(index + 1);
    for (const laterId of later) assert.equal(fs.existsSync(path.join(caseRoot, "driver", "executed", laterId)), false, `${laterId} ran after ${commandId}`);
    for (const cleanupId of cleanupCommands) assert.equal(record(caseRoot, cleanupId).result, "PASS");
    assert.equal(fs.existsSync(path.join(caseRoot, "driver", "executed", "ATOMIC_CUTOVER")), false);
    assert.equal(secretHits(path.join(caseRoot, "evidence")), 0);
    const summary = fs.readFileSync(path.join(caseRoot, "evidence", "FIXTURE_WRAPPER_RESULT.properties"), "utf8");
    assert.match(summary, /^cutover_attempted=false$/m);
    assert.match(summary, /^cutover_count=0$/m);
    assert.match(summary, /^cleanup_result=PASS$/m);
    faultInjectionPassCount += 1;
  }

  for (const [index, cleanupId] of cleanupCommands.entries()) {
    const caseRoot = path.join(temporary, `cleanup-${String(index + 1).padStart(2, "0")}`);
    const result = run(caseRoot, "stage", {
      MARKETCLAW_INJECT_PRIMARY_ID: "FIXTURE_013_SETUP_FIXTURE",
      MARKETCLAW_INJECT_CLEANUP_ID: cleanupId,
      MARKETCLAW_INJECT_EXIT_CODE: "73",
    });
    assert.equal(result.status, 73, `${cleanupId}\n${result.stdout}\n${result.stderr}`);
    const cleanup = record(caseRoot, cleanupId);
    assert.equal(cleanup.stage_id, "SYNTHETIC_FIXTURE_STAGING");
    assert.equal(cleanup.command_id, cleanupId);
    assert.equal(cleanup.exit_code, 73);
    assert.equal(cleanup.result, "FAIL");
    assert.equal(cleanup.cleanup, true);
    assert.equal(cleanup.line_number, expectedLine(cleanupId));
    assert.ok(cleanup.started_at);
    assert.ok(cleanup.completed_at);
    for (const attempted of cleanupCommands) assert.equal(fs.existsSync(path.join(caseRoot, "driver", "executed", attempted)), true);
    assert.equal(secretHits(path.join(caseRoot, "evidence")), 0);
    const summary = fs.readFileSync(path.join(caseRoot, "evidence", "FIXTURE_WRAPPER_RESULT.properties"), "utf8");
    assert.match(summary, /^cleanup_result=FAIL$/m);
    assert.match(summary, /^cutover_attempted=false$/m);
    faultInjectionPassCount += 1;
  }

  const trapRoot = path.join(temporary, "wrapper-exit-trap");
  const trapped = run(trapRoot, "stage", {}, "");
  assert.equal(trapped.status, 1, `${trapped.stdout}\n${trapped.stderr}`);
  const unhandled = record(trapRoot, "WRAPPER_UNHANDLED");
  assert.equal(unhandled.result, "FAIL");
  assert.equal(unhandled.command_label, "err-trap");
  for (const cleanupId of cleanupCommands) assert.equal(record(trapRoot, cleanupId).result, "PASS");
  assert.match(fs.readFileSync(path.join(trapRoot, "evidence", "FIXTURE_WRAPPER_RESULT.properties"), "utf8"), /^cleanup_result=PASS$/m);
  assert.equal(secretHits(path.join(trapRoot, "evidence")), 0);

  const dryRunRoot = path.join(temporary, "successful-dry-run");
  const stage = run(dryRunRoot, "stage");
  assert.equal(stage.status, 0, `${stage.stdout}\n${stage.stderr}`);
  for (const commandId of primaryCommands) assert.equal(record(dryRunRoot, commandId).result, "PASS");
  assert.equal(secretHits(path.join(dryRunRoot, "evidence")), 0);
  const cleanup = run(dryRunRoot, "cleanup", {}, "");
  assert.equal(cleanup.status, 0, `${cleanup.stdout}\n${cleanup.stderr}`);
  for (const commandId of cleanupCommands) assert.equal(record(dryRunRoot, commandId).result, "PASS");
  assert.equal(secretHits(path.join(dryRunRoot, "evidence")), 0);
  assert.equal(fs.existsSync(path.join(dryRunRoot, "driver", "executed", "ATOMIC_CUTOVER")), false);

  const output = `faultInjection=PASS passCount=${faultInjectionPassCount} failCount=0 primaryCommands=${primaryCommands.length} cleanupCommands=${cleanupCommands.length} commandNotFound=true fileCopyFailure=true permissionFailure=true jsonConfigFailure=true networkFailure=true childNonzero=true sensitiveStderrRedacted=true cleanupFailureObservable=true successfulDryRun=true externalFixtureSourceRequired=false secretScanHits=0 cutoverAttempted=false cutoverCount=0`;
  console.log(output);
  if (process.env.MARKETCLAW_FAULT_EVIDENCE_FILE) fs.writeFileSync(process.env.MARKETCLAW_FAULT_EVIDENCE_FILE, `${output}\n`);
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
