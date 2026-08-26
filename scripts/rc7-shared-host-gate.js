const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const profile = path.join(root, "deployment", "shared-host");
const rc6Baseline = "58f00368493e665e18b86fd4aa4e5f3b8a86fa38";

function read(relative) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

function serviceBlock(compose, service) {
  const match = compose.match(new RegExp(`\\n  ${service}:\\n([\\s\\S]*?)(?=\\n  [a-zA-Z][a-zA-Z0-9_-]*:\\n|\\nnetworks:\\n)`));
  assert.ok(match, `missing Compose service: ${service}`);
  return match[1];
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", ...options });
  assert.equal(result.status, 0, `${command} ${args.join(" ")} failed\n${result.stdout || ""}\n${result.stderr || ""}`);
  return result.stdout;
}

const compose = read("deployment/shared-host/compose.yml");
const app = serviceBlock(compose, "app");
const postgres = serviceBlock(compose, "postgres");
const caddyService = serviceBlock(compose, "caddy");

assert.match(compose, /^name: \$\{MARKETCLAW_COMPOSE_PROJECT_NAME:-marketclaw-rc7-shared-host\}$/m);
assert.doesNotMatch(app, /^    ports:/m, "app may not publish a host port");
assert.doesNotMatch(postgres, /^    ports:/m, "postgres may not publish a host port");
assert.match(app, /^    expose:\r?\n      - "3000"$/m);
assert.match(postgres, /^    expose:\r?\n      - "5432"$/m);
assert.match(caddyService, /^    ports:\r?\n      - "127\.0\.0\.1:3210:80"$/m);
assert.doesNotMatch(caddyService, /(?:^|["'])80:80(?:["']|$)|(?:^|["'])443:443(?:["']|$)/m);
assert.doesNotMatch(compose, /0\.0\.0\.0:(?:3000|5432|6379)|(?:^|["'])\s*(?:3000|5432|6379):(?:3000|5432|6379)/m);
assert.match(compose, /MARKETCLAW_IMAGE:\?MARKETCLAW_IMAGE must be an immutable release image digest/);
assert.doesNotMatch(compose, /image:\s*[^\n]*:latest(?:\s|$)/i);

for (const [name, block] of [["app", app], ["postgres", postgres], ["caddy", caddyService]]) {
  assert.match(block, /^    restart: unless-stopped$/m, `${name} restart policy`);
  assert.match(block, /^    cpus: "[0-9.]+"$/m, `${name} CPU limit`);
  assert.match(block, /^    mem_limit: [0-9]+[mg]$/m, `${name} memory limit`);
  assert.match(block, /^    healthcheck:$/m, `${name} health check`);
  assert.match(block, /^    logging:\r?\n      driver: local\r?\n      options:\r?\n        max-size: "10m"\r?\n        max-file: "5"$/m, `${name} log rotation`);
}

assert.match(compose, /^  marketclaw-edge:$/m);
assert.match(compose, /^  marketclaw-database:\r?\n    internal: true$/m);
assert.match(compose, /^  marketclaw-storage:$/m);
assert.match(compose, /^  postgres-data:$/m);

const caddy = read("deployment/shared-host/Caddyfile");
assert.match(caddy, /auto_https off/);
assert.match(caddy, /admin off/);
assert.match(caddy, /^:80 \{/m);
assert.doesNotMatch(caddy, /https:\/\/|tls\s|:443/);
assert.match(caddy, /path \/internal\/health/);
assert.match(caddy, /reverse_proxy app:3000/);
for (const header of ["Host", "X-Forwarded-Host", "X-Forwarded-Proto", "X-Forwarded-For", "X-Real-IP"]) {
  assert.match(caddy, new RegExp(`header_up ${header.replace(/-/g, "\\-")}`), `missing ${header}`);
}

const vhost = read("deployment/shared-host/nginx/market.zhengmu.cn.conf.template");
const serverNames = [...vhost.matchAll(/server_name\s+([^;]+);/g)].map(match => match[1].trim());
assert.deepEqual(serverNames, ["market.zhengmu.cn", "market.zhengmu.cn"]);
assert.match(vhost, /return 301 https:\/\/\$host\$request_uri/);
assert.match(vhost, /proxy_pass http:\/\/marketclaw_active/);
assert.match(vhost, /auth_basic off;/);
assert.doesNotMatch(vhost, /auth_basic\s+(?!off;)/);
for (const header of ["Host", "X-Forwarded-Host", "X-Forwarded-Proto", "X-Forwarded-For", "X-Real-IP", "Upgrade", "Connection"]) {
  assert.match(vhost, new RegExp(`proxy_set_header ${header.replace(/-/g, "\\-")} `), `target vhost missing ${header}`);
}
assert.match(vhost, /client_max_body_size 50m/);
assert.match(vhost, /proxy_read_timeout 300s/);

const rc7Upstream = read("deployment/shared-host/nginx/upstream-rc7.conf");
const rc5Upstream = read("deployment/shared-host/nginx/upstream-rc5-rollback.conf");
assert.match(rc7Upstream, /server 127\.0\.0\.1:3210;/);
assert.doesNotMatch(rc7Upstream, /127\.0\.0\.1:3202/);
assert.match(rc5Upstream, /server 127\.0\.0\.1:3202;/);
assert.doesNotMatch(rc5Upstream, /127\.0\.0\.1:3210/);

const operationScripts = ["snapshot.sh", "deploy.sh", "health-check.sh", "verify.sh", "backup.sh", "restore.sh", "rollback.sh"];
for (const script of operationScripts) {
  const source = read(`deployment/shared-host/scripts/${script}`);
  assert.match(source, /MARKETCLAW_DRY_RUN|common\.sh/, `${script} must support dry-run`);
  assert.doesNotMatch(source, /set\s+-x|printenv|docker\s+system\s+prune|env\s*\|/, `${script} unsafe output or global cleanup`);
}
assert.match(read("deployment/shared-host/scripts/deploy.sh"), /capacity_gate/);
assert.match(read("deployment/shared-host/scripts/deploy.sh"), /require_loopback_port_free/);
assert.doesNotMatch(read("deployment/shared-host/scripts/deploy.sh"), /nginx\s+-s\s+reload|systemctl\s+reload\s+nginx/);
assert.match(read("deployment/shared-host/scripts/rollback.sh"), /upstream-rc5-rollback\.conf/);
assert.match(read("deployment/shared-host/scripts/rollback.sh"), /nginx -t/);
assert.match(read("deployment/shared-host/scripts/rollback.sh"), /rc7DataPreserved=true/);

const runbook = read("docs/operations/MARKETCLAW_SHARED_HOST_RC7_RUNBOOK.md");
assert.match(runbook, /`disk_free`/);
assert.match(runbook, /below 25 GB/);
assert.match(runbook, /`disk_usedPercent`/);
assert.match(runbook, /greater than or equal to 80%/);
assert.match(runbook, /free root-disk space is at least 35 GB/);
assert.match(runbook, /use is at most 70%/);
assert.match(runbook, /Do not create a paid service/);

const envExample = read("deployment/shared-host/.env.example");
for (const line of envExample.split(/\r?\n/)) {
  if (!/^[A-Z][A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|API_KEY)[A-Z0-9_]*=/.test(line)) continue;
  assert.match(line, /=\s*""\s*$/, `secret example must be empty: ${line.split("=")[0]}`);
}
assert.doesNotMatch(envExample, /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/);

const migrations = fs.readdirSync(path.join(root, "prisma", "migrations"), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join(root, "prisma", "migrations", entry.name, "migration.sql")));
assert.equal(migrations.length, 9, "RC7 must retain exactly nine migrations");

run("git", ["cat-file", "-e", `${rc6Baseline}^{commit}`]);
const protectedDiff = spawnSync("git", ["diff", "--quiet", rc6Baseline, "--", "app", "components", "lib", "prisma/schema.prisma", "prisma/migrations", "proxy.ts", "Dockerfile"], { cwd: root, encoding: "utf8" });
assert.equal(protectedDiff.status, 0, `business logic or schema changed from RC6\n${protectedDiff.stdout || ""}\n${protectedDiff.stderr || ""}`);

const dedicatedCompose = read("compose.yml");
assert.match(dedicatedCompose, /- "80:80"/);
assert.match(dedicatedCompose, /- "443:443"/);
assert.match(read("Caddyfile"), /\{\$MARKETCLAW_PUBLIC_HOST\}/);

const digest = "1".repeat(64);
const composeEnv = {
  ...process.env,
  MARKETCLAW_COMPOSE_PROJECT_NAME: "marketclaw-rc7-gate",
  MARKETCLAW_ENV_FILE: ".env.example",
  MARKETCLAW_IMAGE: `ghcr.io/example/marketclaw@sha256:${digest}`,
  MARKETCLAW_POSTGRES_IMAGE: `postgres@sha256:${digest}`,
  MARKETCLAW_CADDY_IMAGE: `caddy@sha256:${digest}`,
  MARKETCLAW_RELEASE_ID: "v1.0.0-rc7-gate",
  POSTGRES_DB: "marketclaw_gate",
  POSTGRES_USER: "marketclaw_gate",
  POSTGRES_PASSWORD: "synthetic-gate-only"
};
run("docker", ["compose", "--project-directory", profile, "--file", path.join(profile, "compose.yml"), "config", "--quiet"], { env: composeEnv });

const shell = process.platform === "win32"
  ? path.join(process.env.ProgramFiles || "C:\\Program Files", "Git", "bin", "sh.exe")
  : "sh";
if (process.platform === "win32") assert.ok(fs.existsSync(shell), `Git shell not found: ${shell}`);
const scriptDirectory = path.join(profile, "scripts");
for (const script of ["common.sh", ...operationScripts]) {
  run(shell, ["-n", path.join(scriptDirectory, script)]);
}

const syntheticSecret = "synthetic-rc7-gate-secret-not-production";
const dryRunEnv = {
  ...composeEnv,
  MARKETCLAW_DRY_RUN: "true",
  MARKETCLAW_EXPECTED_COMMIT: "2".repeat(40),
  MARKETCLAW_EXPECTED_RELEASE_TAG: "v1.0.0-rc7",
  MARKETCLAW_HEALTH_URL: "http://127.0.0.1:3210",
  MARKETCLAW_SNAPSHOT_ROOT: "/tmp/marketclaw-rc7-snapshots",
  MARKETCLAW_BACKUP_ROOT: "/tmp/marketclaw-rc7-off-host-backup",
  MARKETCLAW_OFF_HOST_BACKUP_CONFIRMED: "true",
  MARKETCLAW_NGINX_VHOST_PATH: "/etc/nginx/marketclaw/market.zhengmu.cn.conf",
  MARKETCLAW_NGINX_UPSTREAM_PATH: "/etc/nginx/marketclaw/active-upstream.conf",
  MARKETCLAW_RESTORE_APPROVED: "I_UNDERSTAND_THIS_REPLACES_RC7_DATA",
  MARKETCLAW_ROLLBACK_APPROVED: "SWITCH_MARKETCLAW_ONLY_TO_RC5",
  MARKETCLAW_ROLLBACK_EVIDENCE_ROOT: "/tmp/marketclaw-rc7-rollback",
  MARKETCLAW_VERIFY_ADMIN_EMAIL: "admin@example.invalid",
  MARKETCLAW_VERIFY_ADMIN_PASSWORD: syntheticSecret,
  MARKETCLAW_VERIFY_SALES_EMAIL: "sales@example.invalid",
  MARKETCLAW_VERIFY_SALES_PASSWORD: syntheticSecret,
  MARKETCLAW_VERIFY_CROSS_TENANT_PATH: "/api/state?customerId=synthetic-cross-tenant",
  MARKETCLAW_VERIFY_RESTART: "true",
  MARKETCLAW_RC5_HEALTH_URL: "http://127.0.0.1:3202"
};
const dryRunInvocations = [
  ["snapshot.sh"],
  ["deploy.sh"],
  ["health-check.sh"],
  ["verify.sh"],
  ["backup.sh"],
  ["restore.sh", "/tmp/marketclaw-rc7-off-host-backup/synthetic"],
  ["rollback.sh"]
];
for (const [script, ...args] of dryRunInvocations) {
  const output = run(shell, [path.join(scriptDirectory, script), ...args], { env: dryRunEnv });
  assert.match(output, /DRY_RUN/, `${script} did not report dry-run`);
  assert.doesNotMatch(output, new RegExp(syntheticSecret), `${script} exposed a secret`);
}

console.log("rc7SharedHostGate=PASS compose=true loopbackOnly=true publicDatabasePortsAbsent=true internalCaddy=true nginxTemplate=true blueGreen=true rollback=true migrationCount=9 businessLogicChanged=false schemaChanged=false secretScan=true");
