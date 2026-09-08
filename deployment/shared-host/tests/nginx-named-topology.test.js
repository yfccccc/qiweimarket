"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { verifyNamed, NAMED_VHOST_SHA256, NAMED_INCLUDES } = require("../tools/nginx-upstream-transform");
const profile = path.resolve(__dirname, "..");
const shellPath = value => process.platform === "win32" ? value.replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`).replace(/\\/g, "/") : value;

// Exact non-secret includes observed read-only on 2026-09-08. No auth file is read.
const includeSources = [String.raw`location = /preprod/cnas-63883d14 {
    return 308 /preprod/cnas-63883d14/;
}

location ^~ /preprod/cnas-63883d14/ {
    proxy_pass http://127.0.0.1:3311;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection \"upgrade\";
    proxy_redirect off;
}
`, `location = /preprod/marketclaw-v0140-rc3-137b924 {
    auth_basic "MarketClaw rc3 preproduction";
    auth_basic_user_file /www/server/nginx/conf/.htpasswd_marketclaw_rc3_137b924;
    proxy_pass http://127.0.0.1:3301;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-Prefix /preprod/marketclaw-v0140-rc3-137b924;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}

location ^~ /preprod/marketclaw-v0140-rc3-137b924/ {
    auth_basic "MarketClaw rc3 preproduction";
    auth_basic_user_file /www/server/nginx/conf/.htpasswd_marketclaw_rc3_137b924;
    proxy_hide_header Cache-Control;
    add_header Cache-Control "no-store, max-age=0" always;
    proxy_pass http://127.0.0.1:3301;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-Prefix /preprod/marketclaw-v0140-rc3-137b924;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
`];

function createFixture(directory) {
  fs.mkdirSync(path.join(directory, "includes"), { recursive: true });
  const legacy = fs.readFileSync(path.join(__dirname, "fixtures/market.zhengmu.cn.rc5-inline.conf"), "utf8").replace(/\r\n/g, "\n");
  const named = "include /www/server/panel/vhost/nginx/marketclaw-active-upstream.inc;\n" + legacy
    .replaceAll("proxy_pass http://127.0.0.1:3202;", "proxy_pass http://marketclaw_active;")
    .replace("return 301 /replies?leadId=lead-001;\n    }\n\n    location = /api/wecom/events", "return 302 /wecom-sidebar/customer-sandbox;\n    }\n\n    location = /api/wecom/events");
  const vhost = path.join(directory, "market.zhengmu.cn.conf");
  const upstream = path.join(directory, "marketclaw-active-upstream.inc");
  fs.writeFileSync(vhost, named);
  fs.writeFileSync(upstream, "upstream marketclaw_active {\n    server 127.0.0.1:3212;\n    keepalive 32;\n}\n");
  Object.entries(NAMED_INCLUDES).forEach(([name, hash], index) => {
    assert.equal(crypto.createHash("sha256").update(includeSources[index]).digest("hex"), hash, "fixture must match independently observed include bytes");
    fs.writeFileSync(path.join(directory, "includes", name), includeSources[index]);
  });
  assert.equal(crypto.createHash("sha256").update(named).digest("hex"), NAMED_VHOST_SHA256, "fixture must equal the independently observed production vhost");
  return { vhost, upstream, named, env: {
    MARKETCLAW_NGINX_VHOST_PATH: shellPath(vhost), MARKETCLAW_NGINX_UPSTREAM_PATH: shellPath(upstream),
    MARKETCLAW_TOPOLOGY_VHOST_SHA256: NAMED_VHOST_SHA256, MARKETCLAW_MIGRATED_VHOST_SHA256: NAMED_VHOST_SHA256,
  } };
}

function test() {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-named-topology-"));
  let positive = 0, negative = 0, entryNegative = 0;
  try {
    const fixture = createFixture(path.join(temporary, "site"));
    const shell = process.platform === "win32" ? "C:\\Program Files\\Git\\bin\\sh.exe" : "sh";
    const bin = path.join(temporary, "bin");
    fs.mkdirSync(bin);
    // No invalid-entry test may reach a host command or a production service.
    for (const name of ["docker", "curl", "df", "ss"]) fs.writeFileSync(path.join(bin, name), "#!/bin/sh\nprintf '%s\\n' FORBIDDEN_HOST_ACTION >&2\nexit 90\n", { mode: 0o755 });
    const env = {
      ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH || ""}`, ...fixture.env,
      MARKETCLAW_RELEASE_TAG: "v1.0.0", MARKETCLAW_RELEASE_ID: "v1.0.0",
      MARKETCLAW_EXPECTED_REVISION: "c773cf7428fccd246103bb00cce76d776b251de7",
      MARKETCLAW_IMAGE_DIGEST: `sha256:${"1".repeat(64)}`, MARKETCLAW_IMAGE: `ghcr.io/example/marketclaw@sha256:${"1".repeat(64)}`,
      MARKETCLAW_CADDY_IMAGE: `caddy@sha256:${"2".repeat(64)}`,
      MARKETCLAW_ACTIVE_PORT: "3212", MARKETCLAW_ROLLBACK_PORT: "3212", MARKETCLAW_CANDIDATE_PORT: "3213", MARKETCLAW_OCCUPIED_DARK_PORT: "3210",
      MARKETCLAW_ACTIVE_APP_CONTAINER: "active-app", MARKETCLAW_ACTIVE_CADDY_CONTAINER: "active-caddy", MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER: "dark-caddy",
      MARKETCLAW_ACTIVE_IMAGE_ID: `sha256:${"3".repeat(64)}`, MARKETCLAW_ACTIVE_STORAGE_VOLUME: "marketclaw-storage", MARKETCLAW_SHARED_STORAGE_VOLUME: "marketclaw-storage",
      MARKETCLAW_ACTIVE_CONFIG_REFERENCE: shellPath(path.join(temporary, "active.properties")), MARKETCLAW_SHARED_DATABASE_CONTAINER: "marketclaw-db",
      MARKETCLAW_BACKUP_ROOT: shellPath(path.join(temporary, "backup")), MARKETCLAW_BACKUP_STORAGE_CLASS: "host-local",
      MARKETCLAW_HOST_LOCAL_BACKUP_APPROVED: "ALLOW_MARKETCLAW_ONLY_HOST_LOCAL_BACKUP", MARKETCLAW_SNAPSHOT_ROOT: shellPath(path.join(temporary, "snapshot")),
    };
    // Set stub precedence inside the POSIX shell: Git Bash may prepend its own
    // utilities when converting a Windows PATH on process startup.
    const invoke = (entry, dryRun, overrides = {}) => spawnSync(shell, ["-c", 'PATH="$1:$PATH"; export PATH; shift; exec sh "$@"', "named-entry-probe", shellPath(bin), shellPath(path.join(profile, "scripts", entry)), ...(entry === "deploy.sh" ? [] : ["--source", "verified-active"])], {
      cwd: path.resolve(profile, "../.."), encoding: "utf8", env: { ...env, MARKETCLAW_DRY_RUN: dryRun, ...overrides },
    });
    assert.match(verifyNamed(fixture.vhost, fixture.upstream, "3212", NAMED_VHOST_SHA256, NAMED_VHOST_SHA256), /PASS/); positive++;
    for (const tag of ["v1.0.0", "v1.0.0-rc11"]) for (const entry of ["backup.sh", "deploy.sh", "snapshot.sh"]) {
      const result = invoke(entry, "true", { MARKETCLAW_RELEASE_TAG: tag, MARKETCLAW_RELEASE_ID: tag });
      assert.equal(result.status, 0, `${entry} ${tag}\n${result.stderr}`);
      assert.match(result.stdout, /namedTopology=PASS/); assert.match(result.stdout, /dryRun=true/); positive++;
    }
    // Real entry paths must accept the same good topology, then stop at the
    // test-only host-action barrier. This never performs a backup or deployment.
    for (const entry of ["backup.sh", "deploy.sh"]) {
      const result = invoke(entry, "false");
      assert.notEqual(result.status, 0);
      assert.match(result.stdout, /namedTopology=PASS/);
      assert.match(result.stderr, /FORBIDDEN_HOST_ACTION/);
      positive++;
    }
    const rejectEntries = overrides => {
      for (const entry of ["backup.sh", "deploy.sh"]) for (const dryRun of ["true", "false"]) {
        const result = invoke(entry, dryRun, overrides);
        assert.notEqual(result.status, 0, `${entry} dry=${dryRun} must reject`);
        assert.doesNotMatch(result.stderr, /FORBIDDEN_HOST_ACTION/, "invalid topology/identity must fail before all host actions");
        assert.doesNotMatch(result.stdout, /dryRun=true|deploy=PASS|backup=PASS/); entryNegative++;
      }
    };
    const mutations = [
      ["missing", text => text.replace("proxy_pass http://marketclaw_active;", "")],
      ["extra", text => text.replace("proxy_pass http://marketclaw_active;", "proxy_pass http://marketclaw_active;\nproxy_pass http://marketclaw_active;")],
      ["wrong-name", text => text.replace("http://marketclaw_active;", "http://marketclaw_wrong;")],
      ["duplicate-location-same-count", text => text.replace("location = /wecom-sidebar/advisor", "location = /wecom-sidebar/arsenal")],
      ["wrong-route", text => text.replace("location = /wecom-sidebar/advisor", "location = /unapproved")],
      ["wrong-modifier", text => text.replace("location ^~ /api/", "location /api/")],
      ["wrong-domain", text => text.replace("server_name market.zhengmu.cn;", "server_name other.invalid;")],
      ["mixed", text => text.replace("http://marketclaw_active;", "http://127.0.0.1:3212;")],
      ["legacy-inline", text => text.replaceAll("http://marketclaw_active;", "http://127.0.0.1:3212;")],
      ["empty", () => ""],
      ["unresolved", text => text.replace("http://marketclaw_active;", "http://$UPSTREAM;")],
      ["wrong-include-origin", text => text.replace("/nginx/includes/", "/nginx/other/")],
      ["duplicate-include", text => `${text}\ninclude /www/server/panel/vhost/nginx/marketclaw-active-upstream.inc;\n`],
      ["commented-reference", text => text.replace("proxy_pass http://marketclaw_active;", "# proxy_pass http://marketclaw_active;")],
    ];
    for (const [name, mutate] of mutations) {
      fs.writeFileSync(fixture.vhost, mutate(fixture.named));
      assert.throws(() => verifyNamed(fixture.vhost, fixture.upstream, "3212", NAMED_VHOST_SHA256, NAMED_VHOST_SHA256), undefined, name); negative++;
      rejectEntries();
    }
    fs.writeFileSync(fixture.vhost, fixture.named);
    const goodUpstream = fs.readFileSync(fixture.upstream, "utf8");
    for (const bad of ["", goodUpstream.replace("marketclaw_active", "other"), goodUpstream.replace("3212", "3213"), goodUpstream.replace("keepalive 32;", "server 127.0.0.1:3212;"), goodUpstream.replace("3212", "$PORT"), goodUpstream + goodUpstream]) {
      fs.writeFileSync(fixture.upstream, bad);
      assert.throws(() => verifyNamed(fixture.vhost, fixture.upstream, "3212", NAMED_VHOST_SHA256, NAMED_VHOST_SHA256)); negative++; rejectEntries();
    }
    fs.writeFileSync(fixture.upstream, goodUpstream);
    const includeFile = path.join(path.dirname(fixture.vhost), "includes", Object.keys(NAMED_INCLUDES)[0]);
    for (const bad of ["", `${includeSources[0]}\nlocation = /extra { proxy_pass http://marketclaw_active; }\n`]) {
      fs.writeFileSync(includeFile, bad);
      assert.throws(() => verifyNamed(fixture.vhost, fixture.upstream, "3212", NAMED_VHOST_SHA256, NAMED_VHOST_SHA256)); negative++; rejectEntries();
    }
    fs.rmSync(includeFile);
    assert.throws(() => verifyNamed(fixture.vhost, fixture.upstream, "3212", NAMED_VHOST_SHA256, NAMED_VHOST_SHA256)); negative++; rejectEntries();
    fs.writeFileSync(includeFile, includeSources[0]);
    for (const overrides of [
      { MARKETCLAW_TOPOLOGY_VHOST_SHA256: "" }, { MARKETCLAW_TOPOLOGY_VHOST_SHA256: "a".repeat(64) },
      { MARKETCLAW_MIGRATED_VHOST_SHA256: "b".repeat(64) }, { MARKETCLAW_ACTIVE_PORT: "" },
      { MARKETCLAW_ACTIVE_PORT: "3214", MARKETCLAW_ROLLBACK_PORT: "3214" },
      { MARKETCLAW_NGINX_UPSTREAM_PATH: shellPath(path.join(temporary, "other-marketclaw.inc")) },
      { MARKETCLAW_RELEASE_TAG: "" }, { MARKETCLAW_RELEASE_TAG: "v1.0.0;exit 0" },
      { MARKETCLAW_RELEASE_ID: "v1.0.0-rc11" }, { MARKETCLAW_EXPECTED_REVISION: "unresolved" },
      { MARKETCLAW_IMAGE_DIGEST: `sha256:${"4".repeat(64)}` },
    ]) rejectEntries(overrides);
    // Final positive proves rejected mutations cannot poison the good snapshot.
    assert.match(verifyNamed(fixture.vhost, fixture.upstream, "3212", NAMED_VHOST_SHA256, NAMED_VHOST_SHA256), /PASS/); positive++;
    assert.equal(fs.existsSync(path.join(temporary, "backup")), false);
    assert.equal(fs.existsSync(path.join(temporary, "snapshot")), false);
    console.log(`namedTopologyTests=PASS positive=${positive} negativeContract=${negative} negativeEntry=${entryNegative} dryRealParity=true productionWrites=0`);
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}

module.exports = { createFixture };
if (require.main === module) test();
