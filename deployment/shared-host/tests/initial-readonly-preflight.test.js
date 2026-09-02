"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const profile = path.resolve(__dirname, "..");
const controller = path.join(profile, "scripts", "initial-readonly-preflight.ps1");
const powershell = process.env.MARKETCLAW_TEST_POWERSHELL || (process.platform === "win32" ? "pwsh.exe" : "pwsh");
const source = fs.readFileSync(controller, "utf8");
assert.match(source, /\$code = \$LASTEXITCODE/);
assert.doesNotMatch(source, /Invoke-Expression|\beval\b/);
assert.match(source, /initial-readonly-host-gate\.sh/);
assert.match(source, /READONLY_QUERY_AUTHORITY\.properties/);
assert.match(source, /verify-readonly-query-authority\.js/);
assert.match(source, /foreach \(\$query in \$initialQueries\)/);
assert.match(source, /Invoke-SealedInput \$query\.SqlPath/);
assert.doesNotMatch(source, /synthetic-identity-count-readonly\.sql/);
const powershellProbe = spawnSync(powershell, ["-NoProfile", "-Command", "exit 0"], { encoding: "utf8" });
if (powershellProbe.error?.code === "ENOENT") {
  console.log("initialReadonlyPreflightFaultInjection=PASS passCount=0 failCount=0 powershellRuntime=LIMITATION_NOT_INSTALLED staticContract=PASS localWindowsFaultInjectionRequired=true");
  process.exit(0);
}
assert.equal(powershellProbe.status, 0, powershellProbe.stderr || "PowerShell probe failed");
const cases = [
  ["success-zero", "success", 0, false],
  ["first-command-failure-record-success", "host-41", 41, false],
  ["ssh-failure", "host-255", 255, false],
  ["remote-shell-failure", "query-126", 126, false],
  ["docker-exec-failure", "query-125", 125, false],
  ["psql-failure", "query-2", 2, false],
  ["sql-syntax-error", "query-3", 3, false],
  ["on-error-stop", "query-4", 4, false],
  ["empty", "empty", 65, false],
  ["non-numeric", "nonnumeric", 65, false],
  ["multiple-lines", "multiple", 65, false],
  ["truncated", "truncated", 65, false],
  ["secret-stderr", "query-9-secret", 9, false],
  ["primary-and-cleanup", "query-9-secret", 9, true],
];
let pass = 0;
for (const [name, mode, expected, cleanupFailure] of cases) {
  const temporary = fs.mkdtempSync(path.join(path.resolve(profile, "../.."), `.tmp-initial-preflight-${name}-`));
  try {
    const bin = path.join(temporary, "bin");
    const evidence = path.join(temporary, "evidence");
    fs.mkdirSync(bin); fs.mkdirSync(evidence);
    const fake = path.join(bin, "fake-ssh.js");
    fs.writeFileSync(fake, `"use strict";\nlet input="";process.stdin.setEncoding("utf8");process.stdin.on("data",c=>input+=c);process.stdin.on("end",()=>{\nconst mode=process.env.MC_FAKE_MODE;const host=input.includes("host_preflight_schema=1");\nif(host){if(process.argv[3]!=="sh -seu")process.exit(98);if(mode.startsWith("host-")){process.stderr.write("token=SIMULATED_SECRET_PREFLIGHT\\n");process.exit(Number(mode.slice(5)));}process.stdout.write("host_preflight_schema=1\\ndocker_available=true\\nsocket_probe_available=true\\nmount_probe_available=true\\n");return;}\nconst command=process.argv[3]||"";if(!command.includes("exec docker exec -i synthetic-postgres")||!command.includes("ON_ERROR_STOP=1")||!command.includes("$POSTGRES_USER")||!command.includes("$POSTGRES_DB"))process.exit(98);\nif(mode.startsWith("query-")){process.stderr.write("password=SIMULATED_SECRET_PREFLIGHT postgresql://demo:secret@invalid/db\\n");process.exit(Number(mode.split("-")[1]));}\nconst values={empty:"",nonnumeric:"unknown\\n",multiple:"0\\n0\\n",truncated:"0x"};process.stdout.write(Object.hasOwn(values,mode)?values[mode]:"0\\n");\n});\n`);
    const env = { ...process.env, MC_FAKE_MODE: mode, MARKETCLAW_TEST_MODE: "LOCAL_ISOLATED", MARKETCLAW_TEST_SSH_PROGRAM: process.execPath, MARKETCLAW_TEST_SSH_SCRIPT: fake };
    if (cleanupFailure) env.MARKETCLAW_INJECT_INITIAL_READONLY_CLEANUP_FAILURE = "true";
    else delete env.MARKETCLAW_INJECT_INITIAL_READONLY_CLEANUP_FAILURE;
    const result = spawnSync(powershell, ["-NoProfile", "-File", controller, "-SshTarget", "synthetic@example.invalid", "-DatabaseContainer", "synthetic-postgres", "-EvidenceDirectory", evidence], { encoding: "utf8", env });
    assert.equal(result.status, expected, `${name}: ${result.stdout}\n${result.stderr}`);
    const hostFailure = mode.startsWith("host-");
    const recordName = hostFailure ? "INITIAL_RO_000_HOST_PREFLIGHT.json" : "INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT.json";
    const startedName = hostFailure ? "INITIAL_RO_000_HOST_PREFLIGHT.started.json" : "INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT.started.json";
    const started = JSON.parse(fs.readFileSync(path.join(evidence, startedName), "utf8"));
    const record = JSON.parse(fs.readFileSync(path.join(evidence, recordName), "utf8"));
    assert.equal(started.state, "STARTED");
    assert.equal(started.lifecycle_phase, "PRODUCTION_INITIAL_READONLY_GATE");
    assert.equal(record.stage_id, "PRODUCTION_INITIAL_READONLY_GATE");
    assert.equal(record.lifecycle_phase, "PRODUCTION_INITIAL_READONLY_GATE");
    assert.equal(record.command_id, hostFailure ? "INITIAL_RO_000_HOST_PREFLIGHT" : "INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT");
    assert.equal(record.command_label, hostFailure ? "sealed-initial-host-preflight-stdin" : "sealed-initial-synthetic-identity-query-stdin");
    assert.equal(record.exit_code, expected);
    assert.ok(Number.isInteger(record.line_number));
    assert.match(record.stderr_sha256, /^[a-f0-9]{64}$/);
    if (cleanupFailure) assert.equal(record.secondary_cleanup_exit_code, 73);
    const redacted = fs.readFileSync(path.join(evidence, record.redacted_stderr_path), "utf8");
    assert.equal(redacted.includes("SIMULATED_SECRET_PREFLIGHT"), false);
    assert.doesNotMatch(redacted, /demo:secret/);
    if (hostFailure) assert.equal(fs.existsSync(path.join(evidence, "INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT.json")), false);
    else assert.ok(fs.existsSync(path.join(evidence, "INITIAL_RO_000_HOST_PREFLIGHT.json")));
    for (const stage of ["upload", "backup", "start", "login", "cutover"]) assert.equal(fs.existsSync(path.join(temporary, stage)), false);
    pass += 1;
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}

console.log(`initialReadonlyPreflightFaultInjection=PASS passCount=${pass} failCount=0 firstFailurePreserved=true syntheticIdentityQueryTest=PASS laterProductionStageCalls=0`);
