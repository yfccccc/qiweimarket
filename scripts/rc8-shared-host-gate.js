const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { transform, INLINE, NAMED, EXPECTED_LOCATIONS } = require("../deployment/shared-host/tools/nginx-upstream-transform");

const root = path.resolve(__dirname, "..");
const profile = path.join(root, "deployment", "shared-host");
const rc9Baseline = "v1.0.0-rc9";
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const count = (text, needle) => text.split(needle).length - 1;
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", ...options });
  assert.equal(result.status, 0, `${command} ${args.join(" ")} failed\n${result.stdout || ""}\n${result.stderr || ""}`);
  return result.stdout;
}

const compose = read("deployment/shared-host/compose.yml");
assert.match(compose, /^name: \$\{MARKETCLAW_COMPOSE_PROJECT_NAME:-marketclaw-rc8-shared-host\}$/m);
assert.match(compose, /^  app:$/m);
assert.match(compose, /^  caddy:$/m);
assert.doesNotMatch(compose, /^  (?:postgres|redis):$/m, "shared profile must not create a second writable data service");
assert.match(compose, /shared-marketclaw-database:\r?\n    external: true/);
assert.match(compose, /MARKETCLAW_SHARED_DATABASE_NETWORK:\?MARKETCLAW_SHARED_DATABASE_NETWORK is required/);
assert.match(compose, /127\.0\.0\.1:3210:80/);
assert.doesNotMatch(compose, /(?:0\.0\.0\.0:|["'])(?:3000|5432|6379):/);
assert.match(compose, /\/api\/health/);
assert.doesNotMatch(compose, /\/api\/build-info/);
const syntheticDigest = "1".repeat(64);
run("docker", ["compose", "--project-directory", profile, "--file", path.join(profile, "compose.yml"), "config", "--quiet"], { env: {
  ...process.env,
  MARKETCLAW_COMPOSE_PROJECT_NAME: "marketclaw-rc8-gate",
  MARKETCLAW_ENV_FILE: path.join(profile, ".env.example"),
  MARKETCLAW_IMAGE: `ghcr.io/example/marketclaw@sha256:${syntheticDigest}`,
  MARKETCLAW_CADDY_IMAGE: `caddy@sha256:${syntheticDigest}`,
  MARKETCLAW_RELEASE_ID: "v1.0.0-rc8-gate",
  MARKETCLAW_SHARED_DATABASE_NETWORK: "marketclaw-existing-db-gate",
} });

const fixture = read("deployment/shared-host/tests/fixtures/market.zhengmu.cn.rc5-inline.conf");
assert.equal(count(fixture, INLINE), EXPECTED_LOCATIONS);
const includePath = "/www/server/panel/vhost/nginx/marketclaw-active-upstream.conf";
const migrated = transform(fixture, includePath);
assert.equal(count(migrated, INLINE), 0);
assert.equal(count(migrated, NAMED), EXPECTED_LOCATIONS);
assert.equal(transform(migrated, includePath), migrated, "migration must be idempotent");
assert.throws(() => transform(fixture.replace(INLINE, "proxy_pass http://127.0.0.1:9999;"), includePath), /unexpected nginx topology/);
assert.match(read("deployment/shared-host/nginx/upstream-rc5-rollback.conf"), /127\.0\.0\.1:3202/);
assert.match(read("deployment/shared-host/nginx/upstream-rc8.conf"), /127\.0\.0\.1:3210/);

const proxy = read("proxy.ts");
assert.match(proxy, /"\/api\/health"/);
assert.doesNotMatch(proxy, /"\/api\/build-info"/);
assert.match(read("app/api/health/route.ts"), /status: "ok"/);
assert.match(read("deployment/shared-host/scripts/health-check.sh"), /unauth_status/);
assert.match(read("deployment/shared-host/scripts/verify.sh"), /admin\.cookies[\s\S]*\/api\/build-info/);

const snapshot = read("deployment/shared-host/scripts/snapshot.sh");
const backup = read("deployment/shared-host/scripts/backup.sh");
for (const source of ["rc5-current", "rc8-current"]) assert.match(read("deployment/shared-host/scripts/common.sh"), new RegExp(source));
assert.match(snapshot, /environment-variable-names/);
assert.match(backup, /marketclaw_restore_verify_/);
assert.match(backup, /restoredTableCount/);
assert.doesNotMatch(`${snapshot}\n${backup}`, /printenv|set\s+-x|docker\s+system\s+prune/);

const deploy = read("deployment/shared-host/scripts/deploy.sh");
for (const token of ["capacity_gate", "require_loopback_port_free", "require_shared_database_topology", "pull_with_retry", "offline", "verify_repo_digest"]) assert.match(deploy, new RegExp(token));
assert.doesNotMatch(deploy, /compose (?:pull|up)[^\n]*postgres|docker build/);
assert.doesNotMatch(deploy, /nginx -s reload/);
assert.match(read("deployment/shared-host/scripts/nginx-atomic.sh"), /restore_previous/);
assert.match(read("deployment/shared-host/tools/pm2-expected-services.js"), /classification === "required"/);
assert.doesNotMatch(read("deployment/shared-host/tools/pm2-expected-services.js"), /maxia-market/);

const migrations = fs.readdirSync(path.join(root, "prisma", "migrations"), { withFileTypes: true }).filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, "prisma", "migrations", entry.name, "migration.sql")));
assert.equal(migrations.length, 10, "RC10 must contain exactly the reviewed ten migrations");
run("git", ["cat-file", "-e", `${rc9Baseline}^{commit}`]);
const protectedNames = run("git", ["diff", "--name-only", rc9Baseline, "--", "app", "components", "lib", "prisma/schema.prisma", "prisma/migrations", "proxy.ts", "Dockerfile"]).trim().split(/\r?\n/).filter(Boolean);
const protectedUntracked = run("git", ["ls-files", "--others", "--exclude-standard", "--", "app", "components", "lib", "prisma/schema.prisma", "prisma/migrations", "proxy.ts", "Dockerfile"]).trim().split(/\r?\n/).filter(Boolean);
const RC8_REVIEWED_PROTECTED_FILES = [
  "app/admin/page.tsx",
  "app/api/admin/route.ts",
  "app/api/channel/wecom-context/route.ts",
  "app/api/customers/route.ts",
  "app/api/state/route.ts",
  "app/customers/new/page.tsx",
  "app/globals.css",
  "app/login/page.tsx",
  "app/page.tsx",
  "app/wecom-sidebar/action-log/page.tsx",
  "app/wecom-sidebar/advisor/page.tsx",
  "app/wecom-sidebar/arsenal/page.tsx",
  "app/wecom-sidebar/customer-sandbox/page.tsx",
  "components/battle-console.tsx",
  "components/session-actions.tsx",
  "components/wecom-channel-adapter.tsx",
  "lib/battle-store.ts",
  "lib/types.ts",
  "prisma/migrations/20260828090000_minimum_tenant_entry_flow/migration.sql",
  "prisma/schema.prisma"
];
const COMMERCIAL_READINESS_AUTHORIZED_FILES = [
  // Authorized post-RC8 commercial-readiness hardening: production-mode BusinessPack fixture rejection.
  "lib/arena/businesspack-studio-service.ts",
  // Authorized RC13 container security remediation: exact production Dockerfile only.
  "Dockerfile"
];
assert.deepEqual(
  [...new Set([...protectedNames, ...protectedUntracked])].sort(),
  [...RC8_REVIEWED_PROTECTED_FILES, ...COMMERCIAL_READINESS_AUTHORIZED_FILES].sort(),
  "only the reviewed RC10/RC11 files and explicitly authorized commercial-readiness hardening may differ from RC9"
);

const shell = process.platform === "win32" ? path.join(process.env.ProgramFiles || "C:\\Program Files", "Git", "bin", "sh.exe") : "sh";
for (const name of fs.readdirSync(path.join(profile, "scripts")).filter((name) => name.endsWith(".sh"))) run(shell, ["-n", path.join(profile, "scripts", name)]);

const syntheticPm2 = JSON.stringify([{ name: "required-service", pm2_env: { status: "online", SECRET: "must-not-leak" } }, { name: "maxia-market", pm2_env: { status: "stopped" } }]);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-rc8-gate-"));
try {
  const policy = path.join(temporary, "policy.txt");
  fs.writeFileSync(policy, "required=required-service\noptional=optional-service\nremoved=maxia-market\n");
  const pm2Snapshot = run("node", [path.join(profile, "tools", "pm2-expected-services.js"), "snapshot", policy], { input: syntheticPm2 });
  assert.doesNotMatch(pm2Snapshot, /SECRET|must-not-leak/);
  assert.match(pm2Snapshot, /"classification": "required"/);
  const archive = path.join(temporary, "image.tar");
  const manifest = path.join(temporary, "manifest.json");
  fs.writeFileSync(archive, "synthetic archive only");
  const digestImage = `ghcr.io/example/marketclaw@sha256:${"1".repeat(64)}`;
  const labels = JSON.stringify({ "org.opencontainers.image.revision": "2".repeat(40), "org.opencontainers.image.version": "v1.0.0-rc8" });
  run("node", [path.join(profile, "tools", "offline-image-manifest.js"), "create", manifest, archive, digestImage, "2".repeat(40), "v1.0.0-rc8", "sha256:synthetic", labels]);
  run("node", [path.join(profile, "tools", "offline-image-manifest.js"), "verify", manifest, archive, digestImage, "2".repeat(40), "v1.0.0-rc8"]);
} finally { fs.rmSync(temporary, { recursive: true, force: true }); }

const env = {
  ...process.env,
  MARKETCLAW_DRY_RUN: "true", MARKETCLAW_RELEASE_ID: "rc8-gate", MARKETCLAW_IMAGE: `ghcr.io/example/marketclaw@sha256:${syntheticDigest}`,
  MARKETCLAW_CADDY_IMAGE: `caddy@sha256:${syntheticDigest}`, MARKETCLAW_EXPECTED_COMMIT: "2".repeat(40), MARKETCLAW_EXPECTED_RELEASE_TAG: "v1.0.0-rc8",
  MARKETCLAW_SHARED_DATABASE_NETWORK: "marketclaw-existing-db", MARKETCLAW_SHARED_DATABASE_HOST: "postgres", MARKETCLAW_SHARED_DATABASE_CONTAINER: "marketclaw-rc5-postgres-1",
  MARKETCLAW_RC5_PROJECT_NAME: "marketclaw-rc5", MARKETCLAW_RC5_APP_CONTAINER: "marketclaw-rc5-app-1", MARKETCLAW_RC5_DATABASE_CONTAINER: "marketclaw-rc5-postgres-1",
  MARKETCLAW_RC5_COMPOSE_FILE: "/opt/marketclaw/profile/compose.yml", MARKETCLAW_RC5_ENV_FILE: "/opt/marketclaw/profile/.env", MARKETCLAW_RC5_STORAGE_PATH: "/opt/marketclaw/storage",
  MARKETCLAW_NGINX_VHOST_PATH: "/www/server/panel/vhost/nginx/market.zhengmu.cn.conf", MARKETCLAW_NGINX_UPSTREAM_PATH: "/www/server/panel/vhost/nginx/marketclaw-active-upstream.conf",
  MARKETCLAW_NGINX_EVIDENCE_ROOT: "/opt/marketclaw/evidence", MARKETCLAW_SNAPSHOT_ROOT: "/opt/marketclaw/snapshots", MARKETCLAW_BACKUP_ROOT: "/mnt/offhost/marketclaw",
  MARKETCLAW_OFF_HOST_BACKUP_CONFIRMED: "true", MARKETCLAW_RESTORE_APPROVED: "I_UNDERSTAND_THIS_REPLACES_SHARED_MARKETCLAW_DATA", MARKETCLAW_ROLLBACK_APPROVED: "SWITCH_MARKETCLAW_ONLY_TO_RC5",
  MARKETCLAW_VERIFY_ADMIN_EMAIL: "admin@example.invalid", MARKETCLAW_VERIFY_ADMIN_PASSWORD: "synthetic-secret", MARKETCLAW_VERIFY_SALES_EMAIL: "sales@example.invalid", MARKETCLAW_VERIFY_SALES_PASSWORD: "synthetic-secret", MARKETCLAW_VERIFY_CROSS_TENANT_PATH: "/api/state?customerId=test"
};
for (const [script, args] of [["snapshot.sh", ["--source", "rc5-current"]], ["snapshot.sh", ["--source", "rc8-current"]], ["backup.sh", ["--source", "rc5-current"]], ["backup.sh", ["--source", "rc8-current"]], ["deploy.sh", []], ["health-check.sh", []], ["verify.sh", []], ["restore.sh", ["/mnt/offhost/marketclaw/test"]], ["rollback.sh", []], ["nginx-atomic.sh", ["migrate"]]]) {
  assert.match(run(shell, [path.join(profile, "scripts", script), ...args], { env }), /dryRun=true/);
}

console.log("rc8SharedHostGate=PASS sharedDatabaseReused=true secondWritableDatabase=false nginxFixtureLocations=22 authBoundary=true dualSourceSnapshot=true pm2SnapshotPolicy=true offlineImage=true migrationCount=10 protectedDiff=true rc10Baseline=v1.0.0-rc9");
