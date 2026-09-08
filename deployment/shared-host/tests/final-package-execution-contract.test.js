"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { createFixture } = require("./nginx-named-topology.test");

const root = path.resolve(__dirname, "../../..");
const profile = path.join(root, "deployment/shared-host");
const scripts = path.join(profile, "scripts");
const read = name => fs.readFileSync(path.join(scripts, name), "utf8");

assert.match(read("minute-zero-api-from-stdin.sh"), /bash "\$wrapper"/);
assert.match(read("minute-zero-api-from-stdin.sh"), /bash "\$gate"/);
assert.match(read("api-gate-observable.sh"), /bash "\$curl_wrapper"/);
assert.match(read("candidate-transport-orchestrator.sh"), /bash "\$task"/);
assert.match(read("candidate-transport-orchestrator.sh"), /child_exit=\$\?/);
assert.match(read("fixture-stage-observable.sh"), /bash "\$driver"/);
assert.match(read("fixture-stage-observable.sh"), /pipeline_exit_codes/);
assert.doesNotMatch(read("fixture-stage-observable.sh"), /BASH_COMMAND/);
assert.match(fs.readFileSync(path.join(profile, "tools", "normalize-final-package.js"), "utf8"), /relative\.endsWith\("\.sh"\)/);
assert.match(fs.readFileSync(path.join(profile, "tools", "final-package-manifest.js"), "utf8"), /relative\.endsWith\("\.sh"\)/);
const packageBuilder = read("build-final-package.sh");
const packageValidator = fs.readFileSync(path.join(profile, "tools", "verify-final-package.js"), "utf8");
assert.match(packageBuilder, /write_status INCOMPLETE 0 false/);
assert.match(packageBuilder, /trap 'on_exit/);
assert.match(packageBuilder, /git -C "\$repo_root" rev-parse HEAD/);
assert.match(packageBuilder, /refs\/remotes\/origin\/main/);
assert.match(packageBuilder, /PACKAGE_PROVENANCE\.properties/);
assert.match(packageBuilder, /gzip -n/);
assert.match(packageValidator, /actual_embedded_wrapper_commit/);
assert.match(packageValidator, /actual_embedded_application_commit/);
assert.match(packageValidator, /actual_embedded_image_digest/);
const stalePrHead = ["7085eacb3cedc4416d48e856cb02c7da", "8586df45"].join("");
assert.equal(`${packageBuilder}\n${packageValidator}`.includes(stalePrHead), false);
assert.match(read("execute-cutover.sh"), /sh "\$target" switch-candidate/);
assert.match(read("execute-rollback.sh"), /sh "\$target"/);
assert.match(read("rollback.sh"), /sh "\$profile_dir\/scripts\/nginx-atomic\.sh" rollback-verified/);
assert.match(read("deploy.sh"), /sh "\$profile_dir\/scripts\/health-check\.sh"/);
assert.match(read("verify.sh"), /sh "\$profile_dir\/scripts\/health-check\.sh"/);
for (const name of fs.readdirSync(scripts).filter(name => name.endsWith(".sh"))) {
  const source = read(name);
  assert.doesNotMatch(source, /(?:^|[;&|]\s*)"\$profile_dir\/scripts\/[^"]+\.sh"(?:\s|$)/m, `${name} directly executes a nested shell file`);
}

if (process.platform === "win32") {
  console.log("finalPackageExecutionContract=PASS static=true linuxExtraction=CI_REQUIRED");
  process.exit(0);
}

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-final-package-"));
const source = path.join(temporary, "source", "deployment", "shared-host");
const archive = path.join(temporary, "marketclaw-final-package.tar.gz");
const extracted = path.join(temporary, "extract", "marketclaw-final-package", "deployment", "shared-host");
fs.mkdirSync(path.dirname(source), { recursive: true });
fs.cpSync(profile, source, { recursive: true });
const normalize = spawnSync("node", [path.join(source, "tools", "normalize-final-package.js"), path.join(temporary, "source")], {
  encoding: "utf8",
  env: { ...process.env, SOURCE_DATE_EPOCH: "1" },
});
assert.equal(normalize.status, 0, normalize.stderr);
for (const name of fs.readdirSync(path.join(source, "scripts")).filter(name => name.endsWith(".sh"))) fs.chmodSync(path.join(source, "scripts", name), 0o644);
spawnSync("tar", ["-czf", archive, "-C", path.join(temporary, "source"), "deployment"], { stdio: "inherit" });
fs.mkdirSync(path.join(temporary, "extract", "marketclaw-final-package"), { recursive: true });
assert.equal(spawnSync("tar", ["-xzf", archive, "-C", path.join(temporary, "extract", "marketclaw-final-package")]).status, 0);
const extractedScripts = path.join(extracted, "scripts");
for (const name of fs.readdirSync(extractedScripts).filter(name => name.endsWith(".sh"))) fs.chmodSync(path.join(extractedScripts, name), 0o644);

const suffix = "package-contract";
let adminCalls = 0;
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  const basic = Boolean(request.headers.authorization);
  if (url.pathname === "/admin") { response.statusCode = basic ? 307 : 401; response.end(); return; }
  if (url.pathname === "/api/auth/login") {
    let body = "";
    request.on("data", chunk => { body += chunk; });
    request.on("end", () => {
      const role = JSON.parse(body).email.includes("admin") ? "admin" : "sales";
      response.setHeader("Set-Cookie", `marketclaw_v1_session=${role}; Path=/; HttpOnly; Secure; SameSite=Lax`);
      response.statusCode = 200; response.end("{}");
    });
    return;
  }
  if (url.pathname === "/api/admin") { adminCalls += 1; response.statusCode = adminCalls === 1 ? 200 : 403; response.end("{}"); return; }
  if (url.pathname === "/api/state" && url.searchParams.get("businessPackId")?.endsWith("pack-a")) { response.statusCode = 200; response.end(JSON.stringify({ customerId: `rc13-${suffix}-customer-a` })); return; }
  if (url.pathname === "/api/state") { response.statusCode = 404; response.end(JSON.stringify({ code: "RESOURCE_NOT_FOUND" })); return; }
  if (url.pathname === "/api/channel/draft") { response.statusCode = 200; response.end(JSON.stringify({ automaticSendEnabled: false, remoteCallMade: false })); return; }
  if (url.pathname === "/api/auth/logout") { response.statusCode = 200; response.end("{}"); return; }
  response.statusCode = 404; response.end("{}");
});

function runAsync(command, args, options, input = "") {
  return new Promise(resolve => {
    const child = spawn(command, args, { ...options, encoding: "utf8" });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("close", status => resolve({ status, stdout, stderr }));
    child.stdin.end(input);
  });
}

(async () => {
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    const secret = () => crypto.randomBytes(24).toString("base64url");
    const credentials = ["package-contract-basic", secret(), "package-contract-admin@example.invalid", secret(), "package-contract-sales@example.invalid", secret()].join("\n") + "\n";
    const commonEnv = {
      ...process.env,
      MARKETCLAW_DRY_RUN: "true", MARKETCLAW_EXECUTION_CONTRACT_PROBE: "true",
      MARKETCLAW_RELEASE_ID: "v1.0.0-rc13", MARKETCLAW_RELEASE_TAG: "v1.0.0-rc13",
      MARKETCLAW_IMAGE_DIGEST: `sha256:${"1".repeat(64)}`, MARKETCLAW_IMAGE: `ghcr.io/example/marketclaw@sha256:${"1".repeat(64)}`,
      MARKETCLAW_CADDY_IMAGE: `caddy@sha256:${"2".repeat(64)}`, MARKETCLAW_EXPECTED_REVISION: "3".repeat(40),
      MARKETCLAW_ACTIVE_PORT: "3212", MARKETCLAW_ROLLBACK_PORT: "3212", MARKETCLAW_CANDIDATE_PORT: "3213", MARKETCLAW_OCCUPIED_DARK_PORT: "3210",
      MARKETCLAW_ACTIVE_APP_CONTAINER: "active-app", MARKETCLAW_ACTIVE_CADDY_CONTAINER: "active-caddy", MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER: "dark-caddy",
      MARKETCLAW_ACTIVE_IMAGE_ID: `sha256:${"4".repeat(64)}`, MARKETCLAW_ACTIVE_STORAGE_VOLUME: "marketclaw-storage",
      ...createFixture(path.join(temporary, "marketclaw-named-site")).env,
      MARKETCLAW_NGINX_EVIDENCE_ROOT: "/opt/marketclaw/evidence", MARKETCLAW_SHARED_STORAGE_VOLUME: "marketclaw-storage",
      MARKETCLAW_SHARED_DATABASE_CONTAINER: "marketclaw-postgres", MARKETCLAW_ROLLBACK_APPROVED: "SWITCH_MARKETCLAW_ONLY_TO_VERIFIED_ROLLBACK",
      MARKETCLAW_VERIFY_ADMIN_EMAIL: "admin@example.invalid", MARKETCLAW_VERIFY_ADMIN_PASSWORD: "synthetic", MARKETCLAW_VERIFY_SALES_EMAIL: "sales@example.invalid", MARKETCLAW_VERIFY_SALES_PASSWORD: "synthetic",
      MARKETCLAW_VERIFY_CROSS_TENANT_PATH: "/api/state?customerId=synthetic",
    };
    for (const [entry, expected] of [["execute-cutover.sh", "nginx-switch-candidate"], ["execute-rollback.sh", "install-verified-rollback-upstream"], ["deploy.sh", "no-upstream-switch"], ["verify.sh", "tenant-isolation"]]) {
      const phase = entry === "execute-cutover.sh" ? "pre-cutover" : entry === "execute-rollback.sh" ? "post-rollback" : "predeploy";
      const result = await runAsync("bash", [path.join(extractedScripts, entry)], { cwd: extracted, env: { ...commonEnv, MARKETCLAW_DEPLOYMENT_PHASE: phase } });
      assert.equal(result.status, 0, `${entry} failed\n${result.stderr}`);
      assert.match(result.stdout, new RegExp(expected));
    }
    const output = path.join(temporary, "minute-zero-output");
    const minute = await runAsync("bash", [path.join(extractedScripts, "minute-zero-api-from-stdin.sh")], {
      cwd: extracted,
      env: { ...process.env, MARKETCLAW_MINUTE_ZERO_OUTPUT_DIR: output, MARKETCLAW_MINUTE_ZERO_BASE_URL: `http://127.0.0.1:${port}`, MARKETCLAW_MINUTE_ZERO_SUFFIX: suffix, MARKETCLAW_BASIC_RESOLVE: "" },
    }, credentials);
    assert.equal(minute.status, 0, `minute zero failed\n${minute.stderr}`);
    assert.match(minute.stdout, /minuteZero=PASS/);
    const trace = fs.readFileSync(path.join(output, "api-gate", "ASSERTION_EXECUTION_TRACE.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
    assert.ok(trace.length >= 14);
    assert.equal(trace.filter(item => item.result === "FAIL").length, 0);
    assert.equal(trace.find(item => item.assertion_name === "ADMIN_ADMIN_API").actual_status, "200");
    assert.equal(trace.find(item => item.assertion_name === "SALES_ADMIN_API").actual_status, "403");
    const direct = spawnSync("bash", ["-c", '"$1"', "execution-contract-direct-probe", path.join(extractedScripts, "execute-cutover.sh")], { cwd: extracted, env: commonEnv, encoding: "utf8" });
    assert.notEqual(direct.status, 0);
    assert.match(direct.stderr, /execute-cutover\.sh: Permission denied/);
    assert.match(direct.stderr, /line 1/);
    console.log(`finalPackageExecutionContract=PASS exactArchive=true nestedExecuteBits=removed completeCallGraph=true minuteZeroWrapperInterpreter=bash assertions=${trace.length}`);
  } finally {
    server.close();
    fs.rmSync(temporary, { recursive: true, force: true });
  }
})().catch(error => { console.error(error.stack || error); process.exit(1); });
