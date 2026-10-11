const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const ps = path.join(root, "scripts/release-production.ps1");
const psSource = fs.readFileSync(ps, "utf8");
const remote = fs.readFileSync(path.join(root, "deployment/shared-host/scripts/release-formal-slot.sh"), "utf8");

test("one-click entry exposes the complete ordered plan without external writes", () => {
  const declaration = psSource.match(/\$stages\s*=\s*@\(([^)]+)\)/);
  assert.ok(declaration, "ordered stage declaration missing");
  const stages = [...declaration[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(stages, ["local-gate", "push-branch", "github-pr-gate", "immutable-tag", "github-image", "artifact-verify", "server-backup-and-restore", "candidate", "production", "post-acceptance"]);
  assert.match(psSource, /if \(\$PlanOnly\) \{ Write-Output \('oneClickPlan=' \+ \(\$stages -join ' -> '\)\); exit 0 \}/);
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
