"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const profile = path.resolve(__dirname, "..");
const authority = path.join(profile, "READONLY_QUERY_AUTHORITY.properties");
const verifier = path.join(profile, "tools", "verify-readonly-query-authority.js");
const verify = spawnSync(process.execPath, [verifier, "check", profile, authority], { encoding: "utf8" });
assert.equal(verify.status, 0, `${verify.stdout}\n${verify.stderr}`);
const properties = Object.fromEntries(fs.readFileSync(authority, "utf8").trim().split(/\r?\n/).map(line => line.split(/=(.*)/s).slice(0, 2)));
assert.equal(properties.readonly_query_authority_schema_version, "2");
assert.equal(properties.authority_version, "3");
assert.equal(properties.readonly_query_entry_count, "6");
assert.equal(properties.lifecycle_phase_count, "4");
assert.equal(properties.initial_phase_query_count, "1");
assert.equal(properties.post_restore_phase_query_count, "1");
assert.equal(properties.unassigned_query_count, "0");
assert.equal(properties.duplicate_dispatch_count, "0");
assert.equal(properties.lifecycle_coverage, "PASS");
assert.equal(properties.unsealed_readonly_query_count, "0");
assert.equal(properties.masked_exit_risk_count, "0");
assert.equal(properties.first_failure_preserved, "true");

const queries = Array.from({ length: 6 }, (_, offset) => {
  const key = `query.${String(offset + 1).padStart(3, "0")}`;
  return {
    id: properties[`${key}.id`],
    phase: properties[`${key}.phase`],
    controller: properties[`${key}.controller`],
    sql: properties[`${key}.sql`],
    commandId: properties[`${key}.command_id`],
  };
});
assert.equal(new Set(queries.map(query => query.id)).size, 6);
assert.equal(new Set(queries.map(query => query.commandId)).size, 6);
assert.equal(queries.filter(query => query.phase === "PRODUCTION_INITIAL_READONLY_GATE").length, 1);
assert.equal(queries.filter(query => query.phase === "BACKUP_ISOLATED_RESTORE_VERIFY").length, 1);
assert.equal(queries.filter(query => query.phase === "CANDIDATE_HEALTH_CHECK").length, 3);
assert.equal(queries.filter(query => query.phase === "FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION").length, 1);
for (const query of queries) {
  assert.ok(query.id && query.phase && query.controller && query.sql && query.commandId);
  const sql = fs.readFileSync(path.join(profile, query.sql), "utf8");
  assert.match(sql, /BEGIN READ ONLY;/);
  assert.match(sql, /ROLLBACK;/);
}

const scripts = ["common.sh", "backup.sh", "health-check.sh", "sealed-readonly-query.sh", "database-capacity-observable.sh", "initial-readonly-preflight.ps1"].map(name => fs.readFileSync(path.join(profile, "scripts", name), "utf8")).join("\n");
assert.doesNotMatch(scripts, /psql[^\r\n]*\s-c(?:\s|$)/);
assert.match(scripts, /ON_ERROR_STOP=1/);
const initial = fs.readFileSync(path.join(profile, "scripts", "initial-readonly-preflight.ps1"), "utf8");
assert.match(initial, /READONLY_QUERY_AUTHORITY\.properties/);
assert.match(initial, /foreach \(\$query in \$initialQueries\)/);
assert.doesNotMatch(initial, /restored-table-count|migration-count|migration-names|migration-exception-counts|database-capacity/);
const backup = fs.readFileSync(path.join(profile, "scripts", "backup.sh"), "utf8");
assert.ok(backup.indexOf("createdb -U") < backup.indexOf("pg_restore --exit-on-error"));
assert.ok(backup.indexOf("pg_restore --exit-on-error") < backup.indexOf('sealed-readonly-query.sh" restored-table-count'));

function verifyProfile(targetProfile) {
  return spawnSync(process.execPath, [path.join(targetProfile, "tools", "verify-readonly-query-authority.js"), "check", targetProfile, path.join(targetProfile, "READONLY_QUERY_AUTHORITY.properties")], { encoding: "utf8" });
}
function rejectMutation(relative, operation) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "readonly-lifecycle-contract-"));
  const copiedProfile = path.join(temporary, "shared-host");
  fs.cpSync(profile, copiedProfile, { recursive: true });
  const target = path.join(copiedProfile, relative);
  const original = fs.readFileSync(target, "utf8");
  const changed = operation(original);
  assert.notEqual(changed, original, `${relative}: injection did not change source`);
  fs.writeFileSync(target, changed);
  const result = verifyProfile(copiedProfile);
  fs.rmSync(temporary, { recursive: true, force: true });
  assert.notEqual(result.status, 0, `${relative}: mutation unexpectedly passed\n${result.stdout}\n${result.stderr}`);
}
rejectMutation("scripts/common.sh", text => text.replace('sealed-readonly-query.sh" migration-count CANDIDATE_HEALTH_CHECK', 'sealed-readonly-query.sh" migration-count'));
rejectMutation("scripts/common.sh", text => `${text}\n# sealed-readonly-query.sh" migration-names CANDIDATE_HEALTH_CHECK\n`);
rejectMutation("scripts/backup.sh", text => text.replace("BACKUP_ISOLATED_RESTORE_VERIFY", "PRODUCTION_INITIAL_READONLY_GATE"));
rejectMutation("scripts/initial-readonly-preflight.ps1", text => text.replace("foreach ($query in $initialQueries)", "foreach ($query in @())"));
rejectMutation("sql/migration-count-readonly.sql", text => text.replace("BEGIN READ ONLY;", "BEGIN;"));
rejectMutation("READONLY_QUERY_AUTHORITY.properties", text => text.replace("query.001.phase=PRODUCTION_INITIAL_READONLY_GATE", "query.001.phase="));
rejectMutation("READONLY_QUERY_AUTHORITY.properties", text => text.replace("query.006.id=migration-exception-counts", "query.006.id=migration-names"));

console.log("readonlyQueryContract=PASS authorityVersion=3 readonlyQueryEntryCount=6 initialPhaseQueryCount=1 postRestorePhaseQueryCount=1 unassignedQueryCount=0 duplicateDispatchCount=0 lifecycleCoverage=PASS missingDispatchRejected=true duplicateDispatchRejected=true phaseMismatchRejected=true unsealedSqlRejected=true firstFailurePreserved=true");
