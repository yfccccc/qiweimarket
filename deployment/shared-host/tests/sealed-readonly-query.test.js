"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const profile = path.resolve(__dirname, "..");
const script = path.join(profile, "scripts", "sealed-readonly-query.sh");
const windowsBash = "C:\\Program Files\\Git\\bin\\bash.exe";
const bash = process.env.MARKETCLAW_TEST_BASH || (process.platform === "win32" && fs.existsSync(windowsBash) ? windowsBash : "bash");
const bashPath = value => process.platform === "win32" ? `/${path.resolve(value)[0].toLowerCase()}${path.resolve(value).slice(2).replaceAll("\\", "/")}` : path.resolve(value);
const simulatedSecret = "SIMULATED_SECRET_READONLY_123";
const expectedCommandLine = fs.readFileSync(script, "utf8").split(/\r?\n/).findIndex(line => line.startsWith("docker exec -i")) + 1;
const queryContracts = {
  "synthetic-identity-count": ["PRODUCTION_INITIAL_READONLY_GATE", "INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT", "sealed-initial-synthetic-identity-query-stdin", "synthetic-identity-count-readonly.sql"],
  "database-capacity": ["FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION", "DB_CAPACITY_001_READONLY_QUERY", "database-capacity-readonly-stdin", "database-capacity-readonly.sql"],
  "migration-count": ["CANDIDATE_HEALTH_CHECK", "READONLY_DB_002_MIGRATION_COUNT", "sealed-migration-count-readonly-stdin", "migration-count-readonly.sql"],
  "migration-names": ["CANDIDATE_HEALTH_CHECK", "READONLY_DB_003_MIGRATION_NAMES", "sealed-migration-names-readonly-stdin", "migration-names-readonly.sql"],
  "migration-exception-counts": ["CANDIDATE_HEALTH_CHECK", "READONLY_DB_004_MIGRATION_EXCEPTIONS", "sealed-migration-exceptions-readonly-stdin", "migration-exception-counts-readonly.sql"],
  "restored-table-count": ["BACKUP_ISOLATED_RESTORE_VERIFY", "READONLY_DB_005_RESTORED_TABLE_COUNT", "sealed-restored-table-count-readonly-stdin", "restored-table-count-readonly.sql"],
};
const cases = [
  ["synthetic-zero", "synthetic-identity-count", "0\n", 0, 0],
  ["capacity", "database-capacity", "12\n", 0, 0],
  ["migration-count", "migration-count", "10\n", 0, 0],
  ["migration-names", "migration-names", "001_first\n002_second\n", 0, 0],
  ["migration-exceptions", "migration-exception-counts", "0|0|0\n", 0, 0],
  ["restored-table", "restored-table-count", "14\n", 0, 0, "marketclaw_restore_verify_20260902T000000"],
  ["ssh-equivalent-child", "synthetic-identity-count", "", 255, 255],
  ["remote-shell", "synthetic-identity-count", "", 126, 126],
  ["docker-exec", "synthetic-identity-count", "", 125, 125],
  ["psql-missing", "synthetic-identity-count", "", 127, 127],
  ["sql-syntax", "synthetic-identity-count", "", 3, 3],
  ["on-error-stop", "synthetic-identity-count", "0\n", 4, 4],
  ["empty", "synthetic-identity-count", "", 0, 65],
  ["non-numeric", "synthetic-identity-count", "unknown\n", 0, 65],
  ["multiple", "synthetic-identity-count", "0\n0\n", 0, 65],
  ["truncated", "synthetic-identity-count", "0x", 0, 65],
  ["restored-database-missing", "restored-table-count", "", 3, 3, "missing_restore_database"],
  ["primary-and-cleanup", "synthetic-identity-count", "", 9, 9, undefined, true],
  ["cleanup-only", "synthetic-identity-count", "0\n", 0, 73, undefined, true],
];

let pass = 0;
for (const [name, queryId, output, childExit, expected, databaseName, cleanupFailure] of cases) {
  const [phase, commandId, commandLabel, sqlName] = queryContracts[queryId];
  const temporary = fs.mkdtempSync(path.join(path.resolve(profile, "../.."), `.tmp-sealed-query-${name}-`));
  try {
    const bin = path.join(temporary, "bin");
    const evidence = path.join(temporary, "evidence");
    fs.mkdirSync(bin); fs.mkdirSync(evidence);
    const stdinCapture = path.join(temporary, "stdin.sql");
    const docker = path.join(bin, "docker");
    fs.writeFileSync(docker, `#!/usr/bin/env bash\ncat > '${bashPath(stdinCapture)}'\nprintf '%s' '${output.replaceAll("'", "'\\''")}'\nprintf '%s\\n' 'password=${simulatedSecret} token=${simulatedSecret} postgresql://demo:secret@invalid/db' >&2\nexit ${childExit}\n`);
    fs.chmodSync(docker, 0o755);
    const args = [bashPath(script), queryId, phase];
    if (databaseName) args.push(databaseName);
    const env = { ...process.env, PATH: `${bashPath(bin)}:${process.env.PATH}`, MARKETCLAW_READONLY_EVIDENCE_DIR: bashPath(evidence), MARKETCLAW_SHARED_DATABASE_CONTAINER: "synthetic-postgres" };
    if (cleanupFailure) env.MARKETCLAW_INJECT_INITIAL_READONLY_CLEANUP_FAILURE = "true";
    else delete env.MARKETCLAW_INJECT_INITIAL_READONLY_CLEANUP_FAILURE;
    const result = spawnSync(bash, args, { encoding: "utf8", env, timeout: 30000 });
    assert.equal(result.error, undefined, `${name}: sealed query child timed out`);
    assert.equal(result.status, expected, `${name}: ${result.stdout}\n${result.stderr}`);
    const started = JSON.parse(fs.readFileSync(path.join(evidence, `${commandId}.started.json`), "utf8"));
    const record = JSON.parse(fs.readFileSync(path.join(evidence, `${commandId}.json`), "utf8"));
    assert.equal(started.state, "STARTED");
    assert.equal(started.lifecycle_phase, phase);
    assert.equal(record.state, expected === 0 ? "COMPLETED" : "FAILED");
    assert.equal(record.stage_id, phase);
    assert.equal(record.lifecycle_phase, phase);
    assert.equal(record.command_id, commandId);
    assert.equal(record.command_label, commandLabel);
    assert.equal(record.query_id, queryId);
    assert.equal(record.exit_code, expected);
    assert.ok(Number.isInteger(record.line_number) && record.line_number > 0);
    assert.equal(record.line_number, expectedCommandLine);
    assert.equal(record.primary_failure_exit_code, childExit || (expected === 65 ? 65 : 0));
    assert.equal(record.secondary_cleanup_exit_code, cleanupFailure ? 73 : 0);
    assert.match(record.stderr_sha256, /^[a-f0-9]{64}$/);
    const redacted = fs.readFileSync(path.join(evidence, record.redacted_stderr_path), "utf8");
    assert.equal(redacted.includes(simulatedSecret), false);
    assert.doesNotMatch(redacted, /demo:secret/);
    assert.equal(fs.readFileSync(stdinCapture, "utf8"), fs.readFileSync(path.join(profile, "sql", sqlName), "utf8"));
    pass += 1;
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}

{
  const temporary = fs.mkdtempSync(path.join(path.resolve(profile, "../.."), ".tmp-sealed-query-phase-mismatch-"));
  try {
    const evidence = path.join(temporary, "evidence"); fs.mkdirSync(evidence);
    const result = spawnSync(bash, [bashPath(script), "restored-table-count", "PRODUCTION_INITIAL_READONLY_GATE", "temporary_restore"], { encoding: "utf8", timeout: 30000, env: { ...process.env, MARKETCLAW_READONLY_EVIDENCE_DIR: bashPath(evidence), MARKETCLAW_SHARED_DATABASE_CONTAINER: "synthetic-postgres" } });
    assert.equal(result.error, undefined, "phase mismatch case timed out");
    assert.equal(result.status, 64, result.stderr);
    const record = JSON.parse(fs.readFileSync(path.join(evidence, "READONLY_DB_005_RESTORED_TABLE_COUNT.json"), "utf8"));
    assert.equal(record.authorized_phase, "BACKUP_ISOLATED_RESTORE_VERIFY");
    assert.equal(record.requested_phase, "PRODUCTION_INITIAL_READONLY_GATE");
    assert.equal(record.exit_code, 64);
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}

{
  const temporary = fs.mkdtempSync(path.join(path.resolve(profile, "../.."), ".tmp-sealed-query-restore-target-required-"));
  try {
    const evidence = path.join(temporary, "evidence"); fs.mkdirSync(evidence);
    const result = spawnSync(bash, [bashPath(script), "restored-table-count", "BACKUP_ISOLATED_RESTORE_VERIFY"], { encoding: "utf8", timeout: 30000, env: { ...process.env, MARKETCLAW_READONLY_EVIDENCE_DIR: bashPath(evidence), MARKETCLAW_SHARED_DATABASE_CONTAINER: "synthetic-postgres" } });
    assert.equal(result.error, undefined, "restore target case timed out");
    assert.equal(result.status, 64, result.stderr);
    const record = JSON.parse(fs.readFileSync(path.join(evidence, "READONLY_DB_005_RESTORED_TABLE_COUNT.json"), "utf8"));
    assert.equal(record.exit_code, 64);
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}

console.log(`sealedReadonlyQueryFaultInjection=PASS passCount=${pass + 2} failCount=0 lifecyclePhaseEnforced=true missingTemporaryDatabaseFailsSafe=true firstFailurePreserved=true sensitiveValueHits=0`);
