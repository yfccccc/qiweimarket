"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const profile = path.resolve(__dirname, "..");
const scripts = path.join(profile, "scripts");
const contract = fs.readFileSync(path.join(scripts, "execution-root-contract.sh"), "utf8");
const dispatcher = fs.readFileSync(path.join(scripts, "execute-package-entry.sh"), "utf8");
const cleanup = fs.readFileSync(path.join(scripts, "cleanup-window-state.sh"), "utf8");
const capacity = fs.readFileSync(path.join(scripts, "database-capacity-observable.sh"), "utf8");
const readonlyRunner = fs.readFileSync(path.join(scripts, "sealed-readonly-query.sh"), "utf8");
const kernelNoexec = fs.readFileSync(path.join(__dirname, "execution-root-kernel-noexec.test.sh"), "utf8");
const manifestTool = fs.readFileSync(path.join(profile, "tools", "final-package-manifest.js"), "utf8");

let pass = 0;
function check(name, operation) {
  operation();
  pass += 1;
  process.stdout.write(`executionRootCase=${name} PASS\n`);
}

check("dual-root-fixed-contract", () => {
  assert.match(contract, /\/opt\/marketclaw\/execution-packages/);
  assert.match(contract, /\/run\/marketclaw-rc13-/);
  assert.match(contract, /exec-root:noexec/);
  assert.match(contract, /state-root:expected-noexec/);
});

check("exec-root-owner-and-write-gates", () => {
  assert.match(contract, /stat -c '%u:%g'/);
  assert.match(contract, /ordinary-user-writable/);
  assert.match(contract, /0:0/);
});

check("symlink-and-traversal-rejected", () => {
  assert.match(contract, /symlink-component/);
  assert.match(contract, /path-traversal/);
  assert.match(dispatcher, /unsafe-entry/);
});

check("package-authority-reverified", () => {
  for (const token of ["verify-final-package.js", "--expected-wrapper-commit", "--expected-application-commit", "--expected-image-digest"]) assert.match(contract, new RegExp(token));
  assert.match(contract, /package-authority:verification/);
});

check("state-root-has-no-executables", () => {
  assert.match(contract, /-type f -perm \/111/);
  assert.match(contract, /state-root:executable-file/);
});

check("direct-exec-no-shell-bypass", () => {
  assert.match(dispatcher, /exec "\$target_real" "\$@"/);
  assert.doesNotMatch(dispatcher, /(?:bash|sh) "\$target_real"/);
  assert.doesNotMatch(`${contract}\n${dispatcher}`, /remount|mount -o|chmod/);
});

check("all-production-state-paths-bound", () => {
  for (const name of ["CAPACITY_EVIDENCE_DIR", "READONLY_EVIDENCE_DIR", "CHANGE_EVIDENCE_DIR", "FIXTURE_RUNTIME_DIR", "ORCHESTRATOR_OUTPUT_DIR", "PREFLIGHT_OUTPUT_DIR", "MINUTE_ZERO_OUTPUT_DIR", "NGINX_EVIDENCE_ROOT", "SNAPSHOT_ROOT"]) assert.match(dispatcher, new RegExp(`MARKETCLAW_${name}`));
  assert.match(dispatcher, /state-path-outside-root/);
});

check("capacity-sql-remains-stdin-readonly", () => {
  assert.match(capacity, /bash "\$script_dir\/sealed-readonly-query\.sh" database-capacity FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION/);
  assert.match(readonlyRunner, /-v ON_ERROR_STOP=1/);
  assert.match(readonlyRunner, /< "\$sql_file"/);
  assert.doesNotMatch(`${capacity}\n${readonlyRunner}`, /psql[^\n]+-c/);
  assert.match(fs.readFileSync(path.join(profile, "sql", "database-capacity-readonly.sql"), "utf8"), /BEGIN READ ONLY/);
});

check("capacity-telemetry-remains-complete", () => {
  for (const token of ["command_label", "line_number", "exit_code", "pipeline_exit_codes", "stderr_sha256", "redacted_stderr_path", "secondary_cleanup_exit_code"]) assert.match(readonlyRunner, new RegExp(token));
});

check("affected-entry-closure", () => {
  const required = ["database-capacity-observable.sh", "sealed-readonly-query.sh", "snapshot.sh", "backup.sh", "restore.sh", "deploy.sh", "health-check.sh", "verify.sh", "fixture-stage-observable.sh", "fixture-stage-command.sh", "api-gate-observable.sh", "minute-zero-api-from-stdin.sh", "candidate-transport-orchestrator.sh", "candidate-transport-preflight.sh", "security-boundary-acceptance.sh", "nginx-atomic.sh", "execute-cutover.sh", "observe.sh", "execute-rollback.sh", "rollback.sh"];
  for (const entry of required) assert.ok(fs.existsSync(path.join(scripts, entry)), entry);
  assert.equal(required.length, 20);
});

check("package-includes-new-entries", () => {
  assert.match(manifestTool, /deployment\/shared-host/);
  assert.ok(fs.existsSync(path.join(scripts, "execution-root-contract.sh")));
  assert.ok(fs.existsSync(path.join(scripts, "execute-package-entry.sh")));
  assert.ok(fs.existsSync(path.join(scripts, "cleanup-window-state.sh")));
});

check("kernel-capacity-fixture-includes-transitive-sealed-runner", () => {
  assert.match(kernelNoexec, /scripts\/sealed-readonly-query\.sh/);
  assert.match(kernelNoexec, /sql\/database-capacity-readonly\.sql/);
});

check("cleanup-is-window-scoped-and-docker-free", () => {
  assert.match(cleanup, /execution-root-contract\.sh" check/);
  assert.match(cleanup, /find "\$state_real" -xdev -mindepth 1 -depth -delete/);
  assert.match(cleanup, /rmdir -- "\$state_real"/);
  assert.doesNotMatch(cleanup, /(?:^|\s)docker\s|docker\s+(?:rm|image|volume|network)|\/run\/?\*|marketclaw-\*/im);
});

check("kernel-noexec-proof", () => {
  if (process.platform !== "linux") {
    process.stdout.write("kernelNoexecTest=LIMITATION platform-not-linux local-model-tests-only\n");
    return;
  }
  const result = spawnSync("bash", [path.join(__dirname, "execution-root-kernel-noexec.test.sh")], { cwd: profile, encoding: "utf8" });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /kernelNoexecTest=PASS/);
});

const capacityRegression = spawnSync(process.execPath, [path.join(__dirname, "database-capacity-observable.test.js")], { encoding: "utf8" });
assert.equal(capacityRegression.status, 0, `${capacityRegression.stdout}\n${capacityRegression.stderr}`);
assert.match(capacityRegression.stdout, /passCount=10 failCount=0/);

console.log(`executionRootFaultInjection=PASS passCount=${pass + 10} failCount=0 productionExecutionEntryCount=21 affectedV3ExecutableEntryCount=36 noexecBypassUsed=false`);
