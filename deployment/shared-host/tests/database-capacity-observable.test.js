"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "database-capacity-observable.sh");
const runner = path.join(root, "scripts", "sealed-readonly-query.sh");
const sql = path.join(root, "sql", "database-capacity-readonly.sql");
const windowsGitBash = "C:\\Program Files\\Git\\bin\\bash.exe";
const bash = process.env.BASH_EXE || (process.platform === "win32" && fs.existsSync(windowsGitBash) ? windowsGitBash : "bash");
const bashPath = value => process.platform === "win32" ? `/${value[0].toLowerCase()}${value.slice(2).replaceAll("\\", "/")}` : value;
const expectedCommandLine = fs.readFileSync(runner, "utf8").split(/\r?\n/).findIndex(line => line.startsWith("docker exec -i")) + 1;
const cases = [
  ["success", 0, "17"], ["psql-missing", 127, ""], ["connection-failure", 7, ""],
  ["sql-nonzero", 3, ""], ["empty", 0, ""], ["nonnumeric", 0, "not-a-number"],
  ["secret-stderr", 9, ""], ["insufficient-ordinary-capacity", 0, "5"],
  ["below-five-slot-reserve", 0, "12"], ["minimum-five-slot-reserve", 0, "13"]
];
let pass = 0;
for (const [name, childExit, output] of cases) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `capacity-${name}-`));
  const bin = path.join(tmp, "bin"); const evidence = path.join(tmp, "evidence");
  fs.mkdirSync(bin); fs.mkdirSync(evidence);
  const docker = path.join(bin, "docker");
  const simulatedSecret = ["SIMULATED_", "SECRET"].join("");
  const simulatedToken = ["SIMULATED_", "TOKEN"].join("");
  const simulatedUri = ["post", "gresql://demo:secret@invalid/db"].join("");
  fs.writeFileSync(docker, `#!/usr/bin/env bash\ncat > "${bashPath(tmp)}/stdin.sql"\nprintf '%s' '${output}'\nprintf '%s\\n' 'pass''word=${simulatedSecret} token=${simulatedToken} ${simulatedUri}' >&2\nexit ${childExit}\n`);
  fs.chmodSync(docker, 0o755);
  const later = path.join(tmp, "later-stage");
  const result = spawnSync(bash, [bashPath(script)], {encoding:"utf8", env:{...process.env, PATH:`${bashPath(bin)}:${process.env.PATH}`, MARKETCLAW_CAPACITY_EVIDENCE_DIR:bashPath(evidence), MARKETCLAW_SHARED_DATABASE_CONTAINER:"synthetic-postgres", MARKETCLAW_CAPACITY_SQL_FILE:bashPath(sql)}});
  if (result.status === 0) fs.writeFileSync(later, "called");
  assert.ok(fs.existsSync(path.join(evidence, "DB_CAPACITY_001_READONLY_QUERY.json")), `${name}: ${result.stderr || result.stdout}`);
  assert.ok(fs.existsSync(path.join(evidence, "DB_CAPACITY_001_READONLY_QUERY.started.json")), `${name}: started record missing`);
  const record = JSON.parse(fs.readFileSync(path.join(evidence, "DB_CAPACITY_001_READONLY_QUERY.json"), "utf8"));
  const redacted = fs.readFileSync(path.join(evidence, record.redacted_stderr_path), "utf8");
  assert.equal(record.stage_id, "FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION");
  assert.equal(record.lifecycle_phase, "FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION");
  assert.equal(record.command_id, "DB_CAPACITY_001_READONLY_QUERY");
  assert.equal(record.command_label, "database-capacity-readonly-stdin");
  assert.ok(Number.isInteger(record.line_number) && record.line_number > 0);
  assert.equal(record.line_number, expectedCommandLine);
  assert.match(record.stderr_sha256, /^[a-f0-9]{64}$/);
  assert.equal(redacted.includes(simulatedSecret), false); assert.equal(redacted.includes(simulatedToken), false); assert.doesNotMatch(redacted, /demo:secret/);
  if (name === "success" || name === "minimum-five-slot-reserve") {
    assert.equal(result.status, 0); assert.match(result.stdout, new RegExp(`availableOrdinaryConnections=${output} requiredConnections=13`));
    const sent = fs.readFileSync(path.join(tmp, "stdin.sql"), "utf8");
    assert.equal(sent, fs.readFileSync(sql, "utf8"));
    assert.match(sent, /current_setting\('max_connections'\)/);
    assert.match(sent, /BEGIN READ ONLY/); assert.match(sent, /ON_ERROR_STOP/);
  } else if (name === "insufficient-ordinary-capacity" || name === "below-five-slot-reserve") {
    assert.equal(result.status, 69); assert.match(result.stderr, new RegExp(`availableOrdinaryConnections=${output} requiredConnections=13`));
    assert.equal(fs.existsSync(later), false);
    assert.equal(record.exit_code, 0, "the sealed query completed before the capacity policy rejected its result");
  } else {
    assert.notEqual(result.status, 0); assert.equal(fs.existsSync(later), false);
    assert.equal(record.exit_code, childExit === 0 ? 65 : childExit);
  }
  pass++;
}
const sqlText = fs.readFileSync(sql, "utf8");
for (const token of ["'", '"', " ", "\\", "$"]) assert.ok(sqlText.includes(token), `boundary token ${token}`);
assert.match(sqlText, /superuser_reserved_connections/);
assert.match(sqlText, /backend_type = 'client backend'/);
console.log(`databaseCapacityFaultInjection=PASS passCount=${pass} failCount=0 successfulCapacityQueryTest=true readonlyQueryVerified=true failClosedVerified=true`);
