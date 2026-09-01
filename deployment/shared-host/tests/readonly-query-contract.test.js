"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const profile = path.resolve(__dirname, "..");
const authority = path.join(profile, "READONLY_QUERY_AUTHORITY.properties");
const verify = spawnSync(process.execPath, [path.join(profile, "tools", "verify-readonly-query-authority.js"), "check", profile, authority], { encoding: "utf8" });
assert.equal(verify.status, 0, `${verify.stdout}\n${verify.stderr}`);
const properties = Object.fromEntries(fs.readFileSync(authority, "utf8").trim().split(/\r?\n/).map(line => line.split(/=(.*)/s).slice(0, 2)));
assert.equal(properties.readonly_query_entry_count, "6");
assert.equal(properties.sealed_query_entry_count_before, "1");
assert.equal(properties.unsealed_query_entry_count_before, "5");
assert.equal(properties.unsealed_readonly_query_count, "0");
assert.equal(properties.masked_exit_risk_count_before, "2");
assert.equal(properties.masked_exit_risk_count, "0");
assert.equal(properties.first_failure_preserved, "true");

const scripts = ["common.sh", "backup.sh", "health-check.sh", "sealed-readonly-query.sh", "database-capacity-observable.sh", "initial-readonly-preflight.ps1"]
  .map(name => fs.readFileSync(path.join(profile, "scripts", name), "utf8")).join("\n");
assert.doesNotMatch(scripts, /psql[^\r\n]*\s-c(?:\s|$)/);
assert.doesNotMatch(fs.readFileSync(path.join(profile, "scripts", "health-check.sh"), "utf8"), /database_completed_migration_names\s*\|/);
assert.match(fs.readFileSync(path.join(profile, "scripts", "health-check.sh"), "utf8"), /database_completed_migration_names > "\$database_migrations_raw"/);
for (const relative of ["synthetic-identity-count-readonly.sql", "migration-count-readonly.sql", "migration-names-readonly.sql", "migration-exception-counts-readonly.sql", "restored-table-count-readonly.sql", "database-capacity-readonly.sql"]) {
  const sql = fs.readFileSync(path.join(profile, "sql", relative), "utf8");
  assert.match(sql, /BEGIN READ ONLY;/);
  assert.match(sql, /ROLLBACK;/);
}
const preflight = fs.readFileSync(path.join(profile, "scripts", "initial-readonly-preflight.ps1"), "utf8");
assert.match(preflight, /\$code = \$LASTEXITCODE/);
assert.match(preflight, /secondary_cleanup_exit_code/);
assert.match(preflight, /initial-readonly-host-gate\.sh/);
assert.match(preflight, /synthetic-identity-count-readonly\.sql/);
assert.doesNotMatch(preflight, /Invoke-Expression|\beval\b|psql\s+-c/);
console.log("readonlyQueryContract=PASS readonlyQueryEntryCount=6 sealedQueryEntryCountBefore=1 unsealedQueryEntryCountBefore=5 unsealedReadonlyQueryCount=0 maskedExitRiskCountBefore=2 maskedExitRiskCount=0 firstFailurePreserved=true allReadonlyQueryContractTests=PASS");
