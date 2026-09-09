"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "../../..");
const sourceRollback = fs.readFileSync(path.join(root, "deployment/shared-host/scripts/rollback.sh"), "utf8");
const sourceObserve = fs.readFileSync(path.join(root, "deployment/shared-host/scripts/observe.sh"), "utf8");
assert.match(sourceRollback, /sh "\$profile_dir\/scripts\/nginx-atomic\.sh" rollback-verified/);
assert.match(sourceObserve, /sh "\$profile_dir\/scripts\/rollback\.sh"/);
assert.match(sourceRollback, /verify_topology_vhost/);
assert.doesNotMatch(sourceRollback, /3212/);

const shell = process.platform === "win32"
  ? path.join(process.env.ProgramFiles || "C:\\Program Files", "Git", "bin", "sh.exe")
  : "sh";
const toShellPath = value => process.platform === "win32"
  ? value.replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`).replace(/\\/g, "/")
  : value;
const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.error) throw result.error;
  return result;
};
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-rollback-package-"));

try {
  const windowsSource = path.join(temporary, "windows-source");
  const packageRoot = path.join(temporary, "lf-package");
  const extracted = path.join(temporary, "extracted");
  const scripts = path.join(packageRoot, "deployment/shared-host/scripts");
  fs.mkdirSync(windowsSource, { recursive: true });
  fs.mkdirSync(scripts, { recursive: true });

  const crlfRollback = sourceRollback.replace(/\r?\n/g, "\r\n");
  fs.writeFileSync(path.join(windowsSource, "rollback.sh"), crlfRollback);
  const lfRollback = fs.readFileSync(path.join(windowsSource, "rollback.sh"), "utf8").replace(/\r\n/g, "\n");
  fs.writeFileSync(path.join(scripts, "rollback.sh"), lfRollback, { mode: 0o755 });
  assert.equal(fs.readFileSync(path.join(scripts, "rollback.sh"), "utf8").includes("\r"), false);

  fs.writeFileSync(path.join(scripts, "common.sh"), `#!/usr/bin/env sh
set -eu
profile_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
dry_run=false
require_value() { [ -n "$(printenv "$1")" ]; }
require_topology_contract() { [ "$MARKETCLAW_ACTIVE_PORT" = "$MARKETCLAW_ROLLBACK_PORT" ] && [ "$MARKETCLAW_ACTIVE_PORT" != "$MARKETCLAW_OCCUPIED_DARK_PORT" ] || { printf 'context mismatch\\n' >&2; exit 1; }; }
verify_topology_vhost() { expected=\${2-\${MARKETCLAW_EXPECTED_ACTIVE_PORT-}}; grep -Fq "server 127.0.0.1:$expected;" "$MARKETCLAW_NGINX_UPSTREAM_PATH"; }
verify_active_rollback_target() { printf 'verified-target=%s\\n' "$MARKETCLAW_ROLLBACK_PORT" >> "$ROLLBACK_TEST_LOG"; }
curl() { return 0; }
`);
  fs.writeFileSync(path.join(scripts, "nginx-atomic.sh"), `#!/usr/bin/env sh
set -eu
printf 'nested-action=%s\\n' "$1" >> "$ROLLBACK_TEST_LOG"
[ "\${ROLLBACK_TEST_NESTED_FAIL-false}" != true ] || exit 19
printf 'upstream marketclaw_active {\\n    server 127.0.0.1:3212;\\n    keepalive 32;\\n}\\n' > "$MARKETCLAW_NGINX_UPSTREAM_PATH"
`);
  fs.chmodSync(path.join(scripts, "nginx-atomic.sh"), 0o644);

  const bin = path.join(packageRoot, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "curl"), "#!/usr/bin/env sh\nexit 0\n", { mode: 0o755 });

  const archive = path.join(temporary, "ops-lf.tar");
  let result = run("tar", ["-cf", archive, "-C", packageRoot, "."]);
  assert.equal(result.status, 0, result.stderr);
  fs.mkdirSync(extracted);
  result = run("tar", ["-xf", archive, "-C", extracted]);
  assert.equal(result.status, 0, result.stderr);

  const rollback = path.join(extracted, "deployment/shared-host/scripts/rollback.sh");
  const nested = path.join(extracted, "deployment/shared-host/scripts/nginx-atomic.sh");
  assert.equal(fs.readFileSync(rollback, "utf8").includes("\r"), false, "LF package must not contain CRLF");
  if (process.platform !== "win32") {
    assert.ok((fs.statSync(rollback).mode & 0o111) !== 0, "rollback entry must remain executable after unpack");
    assert.equal(fs.statSync(nested).mode & 0o111, 0, "nested fixture intentionally has no execute bit");
  }

  const upstream = path.join(temporary, "upstream.inc");
  const log = path.join(temporary, "rollback.log");
  const env = {
    ...process.env,
    PATH: `${path.join(extracted, "bin")}${path.delimiter}${process.env.PATH || ""}`,
    MARKETCLAW_ACTIVE_PORT: "3212",
    MARKETCLAW_DEPLOYMENT_PHASE: "rollback", MARKETCLAW_EXPECTED_ACTIVE_PORT: "3213",
    MARKETCLAW_ROLLBACK_PORT: "3212",
    MARKETCLAW_CANDIDATE_PORT: "3213",
    MARKETCLAW_OCCUPIED_DARK_PORT: "3210",
    MARKETCLAW_ACTIVE_APP_CONTAINER: "rc11-app",
    MARKETCLAW_ACTIVE_CADDY_CONTAINER: "rc11-caddy",
    MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER: "rc9-caddy",
    MARKETCLAW_ACTIVE_IMAGE_ID: `sha256:${"1".repeat(64)}`,
    MARKETCLAW_ACTIVE_STORAGE_VOLUME: "rc11-storage",
    MARKETCLAW_TOPOLOGY_VHOST_SHA256: "2".repeat(64),
    MARKETCLAW_MIGRATED_VHOST_SHA256: "3".repeat(64),
    MARKETCLAW_NGINX_VHOST_PATH: path.join(temporary, "market.zhengmu.cn.conf"),
    MARKETCLAW_NGINX_UPSTREAM_PATH: upstream,
    MARKETCLAW_NGINX_EVIDENCE_ROOT: path.join(temporary, "evidence"),
    MARKETCLAW_ROLLBACK_APPROVED: "SWITCH_MARKETCLAW_ONLY_TO_VERIFIED_ROLLBACK",
    ROLLBACK_TEST_LOG: log,
  };
  fs.writeFileSync(env.MARKETCLAW_NGINX_VHOST_PATH, "synthetic vhost\n");

  const shellRollback = toShellPath(rollback);
  fs.writeFileSync(upstream, "upstream marketclaw_active {\n    server 127.0.0.1:3213;\n    keepalive 32;\n}\n");
  result = run(shell, ["-c", '"$1"', "rollback-package-test", shellRollback], { cwd: extracted, env });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /rollback=PASS.*upstreamChanged=true/);
  assert.match(fs.readFileSync(log, "utf8"), /nested-action=rollback-verified/);
  assert.match(fs.readFileSync(upstream, "utf8"), /127\.0\.0\.1:3212/);

  fs.writeFileSync(log, "");
  const unchangedBefore = fs.readFileSync(upstream, "utf8");
  result = run(shell, ["-c", '"$1"', "rollback-package-test", shellRollback], { cwd: extracted, env: { ...env, MARKETCLAW_DEPLOYMENT_PHASE: "post-rollback", MARKETCLAW_EXPECTED_ACTIVE_PORT: "3212" } });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /upstreamChanged=false.*nginxReloaded=false/);
  assert.equal(fs.readFileSync(upstream, "utf8"), unchangedBefore);
  assert.doesNotMatch(fs.readFileSync(log, "utf8"), /nested-action/, "already-restored upstream must skip nested mutation");

  fs.writeFileSync(upstream, "upstream marketclaw_active {\n    server 127.0.0.1:3213;\n    keepalive 32;\n}\n");
  fs.writeFileSync(log, "");
  result = run(shell, ["-c", '"$1"', "rollback-package-test", shellRollback], {
    cwd: extracted,
    env: { ...env, ROLLBACK_TEST_NESTED_FAIL: "true" },
  });
  assert.notEqual(result.status, 0, "nested rollback failure must propagate");
  assert.doesNotMatch(result.stdout, /rollback=PASS/, "failed rollback must never report success");
  assert.match(fs.readFileSync(upstream, "utf8"), /127\.0\.0\.1:3213/);

  result = run(shell, ["-c", '"$1"', "rollback-package-test", shellRollback], {
    cwd: extracted,
    env: { ...env, MARKETCLAW_ACTIVE_PORT: "3210", MARKETCLAW_ROLLBACK_PORT: "3210" },
  });
  assert.notEqual(result.status, 0, "rollback target colliding with the occupied dark slot must fail closed");
  assert.match(result.stderr, /context mismatch/);
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}

console.log("rollbackPackageTests=PASS windowsCrlfToLf=true unpackedEntryRuns=true nestedExecuteBitNotRequired=true rollbackTarget=RC11@127.0.0.1:3212 unchangedUpstreamNoMutation=true failureNeverReportsSuccess=true");
