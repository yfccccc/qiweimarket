"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "../../..");
const script = path.join(root, "deployment/shared-host/scripts/api-gate-observable.sh");
const shell = process.platform === "win32"
  ? path.join(process.env.ProgramFiles || "C:\\Program Files", "Git", "bin", "bash.exe")
  : "bash";
const shellPath = value => process.platform === "win32"
  ? value.replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`).replace(/\\/g, "/")
  : value;
const testTmpRoot = path.join(root, ".tmp-api-gate-tests");
fs.mkdirSync(testTmpRoot, { recursive: true });

let scenario = "pass";
function json(response, status, value, headers = {}) {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(JSON.stringify(value));
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  response.setHeader("x-rc13-gate-request-id", request.headers["x-request-id"] || "missing");
  response.setHeader("x-rc13-gate-upstream-status", "200");
  const chunks = [];
  request.on("data", chunk => chunks.push(chunk));
  request.on("end", () => {
    const cookie = request.headers.cookie || "";
    const admin = cookie.includes("test_session=admin-cookie");
    const sales = cookie.includes("test_session=sales-cookie");
    if (request.method === "POST" && url.pathname === "/api/auth/login") {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const isAdmin = body.email.includes("-admin-a@example.invalid");
      const value = isAdmin ? "admin-cookie" : "sales-cookie";
      const headers = scenario === "cookie_missing" && isAdmin ? {} : {
        "set-cookie": [
          `marketclaw_v1_session=${value}; Path=/; HttpOnly; Secure; SameSite=Lax`,
          `test_session=${value}; Path=/; HttpOnly; SameSite=Lax`,
        ],
      };
      return json(response, 200, { authenticated: true }, headers);
    }
    if (request.method === "GET" && url.pathname === "/api/admin") {
      if (admin) return json(response, 200, { members: [] });
      if (sales) return json(response, scenario === "http_mismatch" ? 200 : 403, { error: "Forbidden" });
      return json(response, 401, { error: "Authentication required" });
    }
    if (request.method === "GET" && url.pathname === "/api/state") {
      if (url.searchParams.get("businessPackId")?.endsWith("-pack-b")) {
        if (scenario === "json_failure") {
          response.writeHead(404, { "content-type": "application/json" });
          return response.end("{invalid-json");
        }
        return json(response, 404, { error: { code: "RESOURCE_NOT_FOUND" } });
      }
      return json(response, 200, { customer: { id: "rc13-observable-test-customer-a" } });
    }
    if (request.method === "POST" && url.pathname === "/api/channel/draft") {
      return json(response, 200, { automaticSendEnabled: false, remoteCallMade: false });
    }
    if (request.method === "POST" && url.pathname === "/api/auth/logout") {
      return json(response, 200, { authenticated: false }, {
        "set-cookie": "marketclaw_v1_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
      });
    }
    return json(response, 404, { error: "unexpected route" });
  });
});

function runGate(baseUrl, testScenario, extra = {}) {
  const output = fs.mkdtempSync(path.join(testTmpRoot, `rc13-gate-${testScenario}-`));
  return new Promise((resolve, reject) => {
    const child = spawn(shell, [script], {
      cwd: root,
      env: {
        ...process.env,
        MARKETCLAW_GATE_OUTPUT_DIR: shellPath(path.relative(root, output)),
        MARKETCLAW_GATE_BASE_URL: baseUrl,
        MARKETCLAW_GATE_SUFFIX: "observable-test",
        MARKETCLAW_GATE_ADMIN_PASSWORD: "synthetic-admin-password-do-not-log",
        MARKETCLAW_GATE_SALES_PASSWORD: "synthetic-sales-password-do-not-log",
        MARKETCLAW_GATE_RUN_ID: `test-${testScenario}`,
        MARKETCLAW_GATE_REQUIRE_EDGE_CORRELATION: "true",
        TMPDIR: shellPath(path.relative(root, testTmpRoot)),
        ...extra,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", status => {
      const tracePath = path.join(output, "ASSERTION_EXECUTION_TRACE.jsonl");
      const resultPath = path.join(output, "CANDIDATE_API_GATE_RESULT.properties");
      const trace = fs.existsSync(tracePath) ? fs.readFileSync(tracePath, "utf8").trim().split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
      const result = fs.existsSync(resultPath) ? fs.readFileSync(resultPath, "utf8") : "";
      resolve({ status, stdout, stderr, trace, result, output });
    });
  });
}

function assertNoSecrets(run) {
  const text = JSON.stringify(run.trace) + run.result + run.stdout + run.stderr;
  assert.doesNotMatch(text, /synthetic-(admin|sales)-password-do-not-log/);
  assert.doesNotMatch(text, /(admin|sales)-cookie/);
}

(async () => {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const base = `http://localhost:${server.address().port}`;
  try {
    scenario = "pass";
    const pass = await runGate(base, "pass");
    assert.equal(pass.status, 0, `${pass.stdout}\n${pass.stderr}\n${pass.result}`);
    assert.match(pass.result, /gate_result=PASS/);
    assert.ok(pass.trace.every(item => item.assertion_name && item.request_id && item.timestamp));
    assert.ok(pass.trace.some(item => item.assertion_name === "ADMIN_ADMIN_API" && item.actual_status === "200"));
    assert.ok(pass.trace.some(item => item.assertion_name === "SALES_ADMIN_API" && item.actual_status === "403"));
    assert.ok(pass.trace.some(item => item.assertion_name === "ADMIN_LOGOUT" && item.actual_status === "200"));
    assert.ok(pass.trace.some(item => item.assertion_name === "SALES_LOGOUT" && item.actual_status === "200"));
    assertNoSecrets(pass);

    scenario = "http_mismatch";
    const mismatch = await runGate(base, "http-mismatch");
    assert.notEqual(mismatch.status, 0);
    assert.ok(mismatch.trace.some(item => item.assertion_name === "SALES_ADMIN_API" && item.failure_class === "HTTP_STATUS_MISMATCH" && item.actual_status === "200"));
    assert.match(mismatch.result, /business_failure_assertion=SALES_ADMIN_API/);
    assertNoSecrets(mismatch);

    const unavailablePort = server.address().port + 10000;
    const curlFailure = await runGate(`http://127.0.0.1:${unavailablePort}`, "curl-failure");
    assert.notEqual(curlFailure.status, 0);
    assert.ok(curlFailure.trace.some(item => item.assertion_name === "ADMIN_LOGIN" && item.failure_class === "CURL_FAILURE" && item.curl_exit_code !== 0));
    assertNoSecrets(curlFailure);

    scenario = "json_failure";
    const jsonFailure = await runGate(base, "json-failure");
    assert.notEqual(jsonFailure.status, 0);
    assert.ok(jsonFailure.trace.some(item => item.assertion_name === "CROSS_TENANT_JSON" && item.failure_class === "JSON_PARSE_FAILURE"));
    assertNoSecrets(jsonFailure);

    scenario = "cookie_missing";
    const cookieMissing = await runGate(base, "cookie-missing");
    assert.notEqual(cookieMissing.status, 0);
    assert.ok(cookieMissing.trace.some(item => item.assertion_name === "ADMIN_SECURE_COOKIE" && item.failure_class === "COOKIE_MISSING"));
    assertNoSecrets(cookieMissing);

    scenario = "pass";
    const cleanupFailure = await runGate(base, "cleanup-failure", { MARKETCLAW_GATE_TEST_CLEANUP_FAIL: "true" });
    assert.notEqual(cleanupFailure.status, 0);
    assert.match(cleanupFailure.result, /business_result=PASS/);
    assert.match(cleanupFailure.result, /cleanup_result=FAIL/);
    assert.ok(cleanupFailure.trace.some(item => item.assertion_name === "CLEANUP" && item.failure_class === "CLEANUP_FAILURE"));
    assertNoSecrets(cleanupFailure);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(testTmpRoot, { recursive: true, force: true });
  }
  console.log("apiGateObservabilityTests=PASS incrementalJsonl=true errExitTrap=true httpMismatch=true curlFailure=true jsonParseFailure=true cookieMissing=true cleanupFailureSeparate=true sensitiveValuesLogged=false");
})().catch(error => {
  console.error(error);
  process.exit(1);
});
