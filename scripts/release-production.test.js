const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const ps = path.join(root, "scripts/release-production.ps1");
const remote = fs.readFileSync(path.join(root, "deployment/shared-host/scripts/release-formal-slot.sh"), "utf8");

test("one-click entry exposes the complete ordered plan without external writes", () => {
  const result = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps,
    "-Version", "v9.9.9", "-Commit", "a".repeat(40), "-PullRequest", "1",
    "-Branch", "codex/release-test",
    "-ServerTarget", "root@example.invalid", "-SshIdentity", "missing", "-PlanOnly"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  for (const stage of ["local-gate", "github-pr-gate", "github-image", "server-backup-and-restore", "candidate", "production", "post-acceptance"]) assert.match(result.stdout, new RegExp(stage));
});

test("remote entry is fail-closed, restores backup, and rolls back only the MarketClaw app", () => {
  for (const marker of ["FORMAL_RELEASE_APPROVED", "database.dump", "pg_restore", "migrate deploy", "old_index", "new_index", "rollback()", "sourceDatabaseRestored=false", "29|1|1"]) assert.match(remote, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(remote, /docker system prune|docker volume rm|DROP TABLE|git pull|git clone/);
});

test("release inputs reject traversal and unsupported versions before operations", () => {
  assert.match(remote, /\^v\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$/);
  assert.match(remote, /\/opt\/marketclaw\/\*/);
  assert.match(remote, /metadata is not in exact release directory/);
});
