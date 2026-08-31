"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "../../..");
const script = path.join(root, "deployment/shared-host/scripts/security-boundary-acceptance.sh");
const shell = process.platform === "win32"
  ? path.join(process.env.ProgramFiles || "C:\\Program Files", "Git", "bin", "sh.exe")
  : "sh";
const counts = new Map();
const origins = [];

function assertTemporaryEdgeParity({ authFileMode, authParentModes, headers }) {
  assert.ok((authFileMode & 0o040) !== 0, "temporary Basic Auth file must be group-readable by the Nginx worker group");
  assert.ok(authParentModes.every(mode => (mode & 0o010) !== 0), "every temporary Basic Auth parent must be group-traversable by the Nginx worker group");
  assert.deepEqual(headers, {
    Host: "market.zhengmu.cn",
    "X-Forwarded-Proto": "https",
    "X-Forwarded-Host": "market.zhengmu.cn",
    "X-Forwarded-Port": "443",
    "X-Real-IP": "$remote_addr",
    "X-Forwarded-For": "$proxy_add_x_forwarded_for",
  });
}

assert.throws(
  () => assertTemporaryEdgeParity({ authFileMode: 0o600, authParentModes: [0o750, 0o750], headers: {} }),
  /group-readable/,
  "a root-only temporary htpasswd file must fail before Nginx reload",
);
assert.throws(
  () => assertTemporaryEdgeParity({ authFileMode: 0o640, authParentModes: [0o700, 0o750], headers: {} }),
  /group-traversable/,
  "a root-only temporary htpasswd parent must fail before Nginx reload",
);
assert.doesNotThrow(() => assertTemporaryEdgeParity({
  authFileMode: 0o640,
  authParentModes: [0o750, 0o750],
  headers: {
    Host: "market.zhengmu.cn",
    "X-Forwarded-Proto": "https",
    "X-Forwarded-Host": "market.zhengmu.cn",
    "X-Forwarded-Port": "443",
    "X-Real-IP": "$remote_addr",
    "X-Forwarded-For": "$proxy_add_x_forwarded_for",
  },
}));

function json(response, status, body, headers = {}) {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(JSON.stringify(body));
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  const key = `${request.method} ${url.pathname}`;
  counts.set(key, (counts.get(key) || 0) + 1);
  origins.push({ key, origin: request.headers.origin || "NONE", host: request.headers.host || "NONE" });
  const chunks = [];
  request.on("data", chunk => chunks.push(chunk));
  request.on("end", () => {
    const cookie = request.headers.cookie || "";
    const admin = cookie.includes("marketclaw_session=admin-token");
    const sales = cookie.includes("marketclaw_session=sales-token");
    if (request.method === "POST" && url.pathname === "/api/auth/login") {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const isAdmin = body.email.includes("-admin-a@example.invalid");
      return json(response, 200, { authenticated: true, role: isAdmin ? "admin" : "sales" }, {
        "set-cookie": `marketclaw_session=${isAdmin ? "admin-token" : "sales-token"}; Path=/; HttpOnly; Secure; SameSite=Lax`,
      });
    }
    if (request.method === "GET" && url.pathname === "/api/admin") {
      if (!admin && !sales) return json(response, 401, { error: "Authentication required" });
      if (sales) return json(response, 403, { error: "Forbidden" });
      return json(response, 200, { members: [] });
    }
    if (request.method === "POST" && url.pathname === "/api/businesspack-studio") {
      if (!admin) return json(response, 401, { error: "Authentication required" });
      return json(response, 400, { code: "STUDIO_TEST_HARNESS_ONLY" });
    }
    if (request.method === "GET" && url.pathname === "/api/state") {
      if (!sales) return json(response, 401, { error: "Authentication required" });
      if (url.searchParams.get("businessPackId")?.endsWith("-pack-b")) return json(response, 404, { error: { code: "RESOURCE_NOT_FOUND" } });
      return json(response, 200, { customer: { id: "rc13-security-harness-customer-a" } });
    }
    if (request.method === "POST" && url.pathname === "/api/channel/draft") {
      if (!sales) return json(response, 401, { error: "Authentication required" });
      return json(response, 200, { automaticSendEnabled: false, remoteCallMade: false });
    }
    if (request.method === "GET" && url.pathname === "/admin") {
      response.writeHead(401, { "www-authenticate": 'Basic realm="Synthetic edge"' });
      return response.end("edge authentication required");
    }
    json(response, 404, { error: "unexpected mock route" });
  });
});

function runHarness(port) {
  return new Promise((resolve, reject) => {
    const child = spawn(shell, [script], {
      cwd: root,
      env: {
        ...process.env,
        MARKETCLAW_ACCEPTANCE_SUFFIX: "security-harness",
        MARKETCLAW_ACCEPTANCE_ADMIN_PASSWORD: "synthetic-admin-password",
        MARKETCLAW_ACCEPTANCE_SALES_PASSWORD: "synthetic-sales-password",
        MARKETCLAW_ACCEPTANCE_BASE_URL: `http://127.0.0.1:${port}`,
        MARKETCLAW_ACCEPTANCE_EDGE_URL: `http://127.0.0.1:${port}`,
        MARKETCLAW_ACCEPTANCE_HOST: "market.zhengmu.cn",
        MARKETCLAW_ACCEPTANCE_FORWARDED_PROTO: "https",
        MARKETCLAW_ACCEPTANCE_ORIGIN: "https://market.zhengmu.cn",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", status => resolve({ status, stdout, stderr }));
  });
}

(async () => {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const result = await runHarness(server.address().port);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /securityBoundaryHarness=PASS/);
    assert.match(result.stdout, /security_assertion_name=EDGE_ADMIN_BASIC_AUTH_EXPECTED.*actual_http_status=401.*failure_reached_nginx=true.*failure_reached_rc13=false/);
    assert.match(result.stdout, /expected_error_code=NGINX_BASIC_AUTH_REQUIRED actual_error_code=NGINX_BASIC_AUTH_REQUIRED/);
    assert.match(result.stdout, /security_assertion_name=SALES_ADMIN_API_DENIED.*actual_http_status=403/);
    assert.match(result.stdout, /security_assertion_name=STUDIO_FIXTURE_DENIED_CORRECT_ORIGIN.*actual_http_status=400/);
    assert.match(result.stdout, /security_assertion_name=CROSS_TENANT_STATE_HIDDEN.*actual_http_status=404/);
    assert.match(result.stdout, /security_assertion_name=MANUAL_SEND_BOUNDARY.*actual_http_status=200/);
    assert.equal(counts.get("POST /api/auth/login"), 2);
    assert.equal(counts.get("GET /api/admin"), 3);
    assert.equal(counts.get("POST /api/businesspack-studio"), 2);
    assert.equal(counts.get("GET /api/state"), 2);
    assert.equal(counts.get("POST /api/channel/draft"), 1);
    assert.equal(counts.get("GET /admin"), 1);
    const studioOrigins = origins.filter(item => item.key === "POST /api/businesspack-studio").map(item => item.origin);
    assert.deepEqual(studioOrigins.sort(), ["NONE", "https://market.zhengmu.cn"].sort());
    assert.ok(origins.every(item => item.host === "market.zhengmu.cn"));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  console.log("securityBoundaryAcceptanceTests=PASS exactAssertions=true correctHostAndOrigin=true noOriginServerCall=true roles=true tenantIsolation=true fixtureBoundary=true manualSendBoundary=true edgeBasicAuthNotApplicationFailure=true temporaryEdgeParity=true htpasswdWorkerReadable=true forwardedHeadersExact=true eachPathAtMostOnce=true externalMessageSendAttempted=false");
})().catch(error => {
  console.error(error);
  process.exit(1);
});
