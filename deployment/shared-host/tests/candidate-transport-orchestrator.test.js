"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "../../..");
const scripts = path.join(root, "deployment/shared-host/scripts");
const preflight = path.join(scripts, "candidate-transport-preflight.sh");
const orchestrator = path.join(scripts, "candidate-transport-orchestrator.sh");
const renderer = path.join(root, "deployment/shared-host/tools/render-candidate-transport-nginx.js");
const read = target => fs.readFileSync(target, "utf8");

assert.match(read(preflight), /RC13_DIRECT_HEALTH[\s\S]*NGINX_CONFIG_TEST[\s\S]*NGINX_START[\s\S]*NGINX_LISTEN[\s\S]*TLS_SNI_HANDSHAKE[\s\S]*EDGE_UNAUTHENTICATED_ADMIN[\s\S]*NGINX_REQUEST_CORRELATION/);
assert.match(read(preflight), /wait_seconds >= 1 && wait_seconds <= 10/);
assert.match(read(preflight), /authorization_supplied=false/);
assert.match(read(preflight), /cookie_supplied=false/);
assert.match(read(orchestrator), /child_exit=\$\?/);
assert.match(read(orchestrator), /exit "\$child_exit"/);
assert.doesNotMatch(read(orchestrator), /^set -[A-Za-z]*e[A-Za-z]*\b/m);

const renderRoot = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-transport-render-"));
try {
  const rendered = path.join(renderRoot, "candidate.conf");
  const render = spawnSync(process.execPath, [renderer, rendered], { encoding: "utf8", env: {
    ...process.env,
    MARKETCLAW_TRANSPORT_RUNTIME: "/run/marketclaw-transport-test",
    MARKETCLAW_TRANSPORT_CERTIFICATE: "/etc/letsencrypt/live/market.zhengmu.cn/fullchain.pem",
    MARKETCLAW_TRANSPORT_CERTIFICATE_KEY: "/etc/letsencrypt/live/market.zhengmu.cn/privkey.pem",
    MARKETCLAW_TRANSPORT_EXISTING_BASIC_AUTH_FILE: "/www/server/pass/market.pass",
    MARKETCLAW_TRANSPORT_LUA_PACKAGE_PATH: "/www/server/nginx/lib/lua/?.lua;;",
    MARKETCLAW_TRANSPORT_HOST: "market.zhengmu.cn",
    MARKETCLAW_TRANSPORT_PORT: "38443",
    MARKETCLAW_TRANSPORT_UPSTREAM: "127.0.0.1:3213",
  } });
  assert.equal(render.status, 0, render.stderr);
  const config = read(rendered);
  assert.match(config, /lua_package_path "\/www\/server\/nginx\/lib\/lua\/\?\.lua;;"/);
  assert.match(config, /listen 127\.0\.0\.1:38443 ssl/);
  assert.match(config, /proxy_pass http:\/\/127\.0\.0\.1:3213/);
  assert.match(config, /auth_basic_user_file \/www\/server\/pass\/market\.pass/);
  assert.doesNotMatch(config, /password|authorization|cookie/i);
} finally {
  fs.rmSync(renderRoot, { recursive: true, force: true });
}

if (process.platform === "win32") {
  console.log("candidateTransportOrchestrator=PASS static=true linuxFaultInjection=CI_REQUIRED");
  process.exit(0);
}

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-transport-orchestrator-"));
try {
  const output = path.join(temporary, "output");
  const child = path.join(temporary, "child.sh");
  fs.writeFileSync(child, "#!/usr/bin/env bash\nexit 0\n", { mode: 0o644 });
  for (const code of [1, 7, 126]) {
    fs.rmSync(output, { recursive: true, force: true });
    const injected = spawnSync("bash", [orchestrator], { encoding: "utf8", env: {
      ...process.env,
      MARKETCLAW_ORCHESTRATOR_OUTPUT_DIR: output,
      MARKETCLAW_ORCHESTRATOR_TASK: child,
      MARKETCLAW_ORCHESTRATOR_INJECT_EXIT_CODE: String(code),
    } });
    assert.equal(injected.status, code, injected.stderr);
    const result = read(path.join(output, "ORCHESTRATOR_RESULT.properties"));
    assert.match(result, /^orchestrator_result=FAIL$/m);
    assert.match(result, new RegExp(`^child_exit_code=${code}$`, "m"));
    assert.doesNotMatch(result, /^orchestrator_result=PASS$/m);
  }

  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, "TRANSPORT_PREFLIGHT_RESULT.properties"), "transport_preflight=FAIL\n");
  const internalFail = spawnSync("bash", [orchestrator], { encoding: "utf8", env: {
    ...process.env,
    MARKETCLAW_ORCHESTRATOR_OUTPUT_DIR: output,
    MARKETCLAW_ORCHESTRATOR_TASK: child,
  } });
  assert.equal(internalFail.status, 1, internalFail.stderr);
  assert.match(read(path.join(output, "ORCHESTRATOR_RESULT.properties")), /^failure_reason=CHILD_RESULT_NOT_PASS$/m);

  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, "TRANSPORT_PREFLIGHT_RESULT.properties"), "transport_preflight=PASS\n");
  const pass = spawnSync("bash", [orchestrator], { encoding: "utf8", env: {
    ...process.env,
    MARKETCLAW_ORCHESTRATOR_OUTPUT_DIR: output,
    MARKETCLAW_ORCHESTRATOR_TASK: child,
  } });
  assert.equal(pass.status, 0, pass.stderr);
  assert.match(read(path.join(output, "ORCHESTRATOR_RESULT.properties")), /^orchestrator_result=PASS$/m);

  console.log("candidateTransportOrchestrator=PASS explicitChildExit=true injected1=true injected7=true injected126=true internalFailCannotPass=true credentialsRequired=false");
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
