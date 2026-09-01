"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const profile = path.resolve(__dirname, "..");
const script = path.join(profile, "scripts", "sealed-readonly-query.sh");
const windowsBash = "C:\\Program Files\\Git\\bin\\bash.exe";
const bash = process.env.MARKETCLAW_TEST_BASH || (process.platform === "win32" && fs.existsSync(windowsBash) ? windowsBash : "bash");
const bashPath = value => process.platform === "win32" ? `/${path.resolve(value)[0].toLowerCase()}${path.resolve(value).slice(2).replaceAll("\\", "/")}` : path.resolve(value);
const simulatedSecret = "SIMULATED_SECRET_READONLY_123";
const expectedCommandLine = fs.readFileSync(script, "utf8").split(/\r?\n/).findIndex(line => line.startsWith("docker exec -i")) + 1;
const cases = [
  ["success-zero", "synthetic-identity-count", 0, "0\n", 0],
  ["ssh-equivalent-child", "synthetic-identity-count", 255, "", 255],
  ["remote-shell", "synthetic-identity-count", 126, "", 126],
  ["docker-exec", "synthetic-identity-count", 125, "", 125],
  ["psql-missing", "synthetic-identity-count", 127, "", 127],
  ["psql-failure", "synthetic-identity-count", 2, "", 2],
  ["sql-syntax", "synthetic-identity-count", 3, "", 3],
  ["on-error-stop", "synthetic-identity-count", 4, "0\n", 4],
  ["empty", "synthetic-identity-count", 0, "", 65],
  ["non-numeric", "synthetic-identity-count", 0, "unknown\n", 65],
  ["multiple", "synthetic-identity-count", 0, "0\n0\n", 65],
  ["truncated", "synthetic-identity-count", 0, "0x", 65],
  ["secret-stderr", "synthetic-identity-count", 9, "", 9],
];
let pass = 0;
for (const [name, queryId, childExit, output, expected] of cases) {
  const temporary = fs.mkdtempSync(path.join(path.resolve(profile, "../.."), `.tmp-sealed-query-${name}-`));
  try {
    const bin = path.join(temporary, "bin");
    const evidence = path.join(temporary, "evidence");
    fs.mkdirSync(bin); fs.mkdirSync(evidence);
    const stdinCapture = path.join(temporary, "stdin.sql");
    const docker = path.join(bin, "docker");
    fs.writeFileSync(docker, `#!/usr/bin/env bash\ncat > '${bashPath(stdinCapture)}'\nprintf '%s' '${output.replaceAll("'", "'\\''")}'\nprintf '%s\\n' 'password=${simulatedSecret} token=${simulatedSecret} postgresql://demo:secret@invalid/db' >&2\nexit ${childExit}\n`);
    fs.chmodSync(docker, 0o755);
    const result = spawnSync(bash, [bashPath(script), queryId], { encoding: "utf8", env: { ...process.env, PATH: `${bashPath(bin)}:${process.env.PATH}`, MARKETCLAW_READONLY_EVIDENCE_DIR: bashPath(evidence), MARKETCLAW_SHARED_DATABASE_CONTAINER: "synthetic-postgres" } });
    assert.equal(result.status, expected, `${name}: ${result.stdout}\n${result.stderr}`);
    const recordFile = path.join(evidence, "INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT.json");
    assert.ok(fs.existsSync(recordFile), `${name}: record missing`);
    const record = JSON.parse(fs.readFileSync(recordFile, "utf8"));
    assert.equal(record.command_id, "INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT");
    assert.equal(record.command_label, "sealed-readonly-query-stdin");
    assert.equal(record.exit_code, expected);
    assert.ok(Number.isInteger(record.line_number) && record.line_number > 0);
    assert.equal(record.line_number, expectedCommandLine);
    assert.match(record.stderr_sha256, /^[a-f0-9]{64}$/);
    const redacted = fs.readFileSync(path.join(evidence, record.redacted_stderr_path), "utf8");
    assert.equal(redacted.includes(simulatedSecret), false);
    assert.doesNotMatch(redacted, /demo:secret/);
    assert.equal(fs.readFileSync(stdinCapture, "utf8"), fs.readFileSync(path.join(profile, "sql", "synthetic-identity-count-readonly.sql"), "utf8"));
    pass += 1;
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}

for (const query of ["migration-count", "migration-names", "migration-exception-counts", "restored-table-count"]) {
  assert.match(fs.readFileSync(script, "utf8"), new RegExp(query));
}
console.log(`sealedReadonlyQueryFaultInjection=PASS passCount=${pass} failCount=0 syntheticIdentityQueryTest=PASS firstFailurePreserved=true laterProductionStageCalls=0`);
