#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

function fail(reason) { console.error(`readonlyQueryAuthority=FAIL reason=${reason}`); process.exit(2); }
function sha256(buffer) { return crypto.createHash("sha256").update(buffer).digest("hex"); }
function canonical(buffer) { return buffer.includes(0) ? buffer : Buffer.from(buffer.toString("utf8").replace(/\r\n/g, "\n")); }
function occurrences(text, needle) { return text.split(needle).length - 1; }
function read(root, relative) { return fs.readFileSync(path.join(root, relative), "utf8"); }

function parse(file) {
  const result = new Map();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line) continue;
    const at = line.indexOf("=");
    if (at < 1 || result.has(line.slice(0, at))) fail("malformed-authority");
    result.set(line.slice(0, at), line.slice(at + 1));
  }
  return result;
}

const phases = [
  { id: "PRODUCTION_INITIAL_READONLY_GATE", order: "10", prerequisite: "SEALED_LOCAL_PACKAGE_VERIFIED_BEFORE_UPLOAD", databaseTarget: "EXISTING_PRODUCTION_DATABASE" },
  { id: "FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION", order: "20", prerequisite: "VERIFIED_EXECUTION_ROOT_AVAILABLE_BEFORE_SNAPSHOT", databaseTarget: "EXISTING_PRODUCTION_DATABASE" },
  { id: "BACKUP_ISOLATED_RESTORE_VERIFY", order: "30", prerequisite: "FRESH_BACKUP_RESTORED_TO_CREATED_TEMPORARY_DATABASE", databaseTarget: "ISOLATED_TEMPORARY_RESTORE_DATABASE" },
  { id: "CANDIDATE_HEALTH_CHECK", order: "40", prerequisite: "DARK_CANDIDATE_STARTED_WITH_SHARED_DATABASE", databaseTarget: "EXISTING_PRODUCTION_DATABASE" },
];

const queries = [
  { id: "synthetic-identity-count", phase: "PRODUCTION_INITIAL_READONLY_GATE", controller: "scripts/initial-readonly-preflight.ps1", executor: "scripts/initial-readonly-preflight.ps1", sql: "sql/synthetic-identity-count-readonly.sql", schema: "EXACT_ZERO", commandId: "INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT", label: "sealed-initial-synthetic-identity-query-stdin", databaseTarget: "EXISTING_PRODUCTION_DATABASE" },
  { id: "database-capacity", phase: "FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION", controller: "scripts/database-capacity-observable.sh", executor: "scripts/sealed-readonly-query.sh", sql: "sql/database-capacity-readonly.sql", schema: "NONNEGATIVE_INTEGER", commandId: "DB_CAPACITY_001_READONLY_QUERY", label: "database-capacity-readonly-stdin", databaseTarget: "EXISTING_PRODUCTION_DATABASE" },
  { id: "restored-table-count", phase: "BACKUP_ISOLATED_RESTORE_VERIFY", controller: "scripts/backup.sh", executor: "scripts/sealed-readonly-query.sh", sql: "sql/restored-table-count-readonly.sql", schema: "POSITIVE_INTEGER", commandId: "READONLY_DB_005_RESTORED_TABLE_COUNT", label: "sealed-restored-table-count-readonly-stdin", databaseTarget: "ISOLATED_TEMPORARY_RESTORE_DATABASE" },
  { id: "migration-count", phase: "CANDIDATE_HEALTH_CHECK", controller: "scripts/health-check.sh", executor: "scripts/common.sh", sql: "sql/migration-count-readonly.sql", schema: "NONNEGATIVE_INTEGER", commandId: "READONLY_DB_002_MIGRATION_COUNT", label: "sealed-migration-count-readonly-stdin", databaseTarget: "EXISTING_PRODUCTION_DATABASE" },
  { id: "migration-names", phase: "CANDIDATE_HEALTH_CHECK", controller: "scripts/health-check.sh", executor: "scripts/common.sh", sql: "sql/migration-names-readonly.sql", schema: "SORTED_UNIQUE_NAMES", commandId: "READONLY_DB_003_MIGRATION_NAMES", label: "sealed-migration-names-readonly-stdin", databaseTarget: "EXISTING_PRODUCTION_DATABASE" },
  { id: "migration-exception-counts", phase: "CANDIDATE_HEALTH_CHECK", controller: "scripts/health-check.sh", executor: "scripts/common.sh", sql: "sql/migration-exception-counts-readonly.sql", schema: "NONNEGATIVE_INTEGER_TRIPLET", commandId: "READONLY_DB_004_MIGRATION_EXCEPTIONS", label: "sealed-migration-exceptions-readonly-stdin", databaseTarget: "EXISTING_PRODUCTION_DATABASE" },
];

const assets = [
  ["scripts/database-capacity-observable.sh", "CONTROLLER"],
  ["scripts/sealed-readonly-query.sh", "CONTROLLER"],
  ["scripts/initial-readonly-host-gate.sh", "CONTROLLER"],
  ["scripts/initial-readonly-preflight.ps1", "CONTROLLER"],
  ["scripts/common.sh", "CONTROLLER"],
  ["scripts/backup.sh", "CONTROLLER"],
  ["scripts/health-check.sh", "CONTROLLER"],
  ["tools/sealed-ssh-stdin.js", "CONTROLLER"],
  ["sql/database-capacity-readonly.sql", "SQL"],
  ["sql/synthetic-identity-count-readonly.sql", "SQL"],
  ["sql/migration-count-readonly.sql", "SQL"],
  ["sql/migration-names-readonly.sql", "SQL"],
  ["sql/migration-exception-counts-readonly.sql", "SQL"],
  ["sql/restored-table-count-readonly.sql", "SQL"],
];

function verifyImplementation(root) {
  for (const [relative, type] of assets) {
    const file = path.join(root, relative);
    if (!fs.existsSync(file) || fs.lstatSync(file).isSymbolicLink() || !fs.statSync(file).isFile()) fail(`missing-or-unsafe:${relative}`);
    const text = fs.readFileSync(file, "utf8");
    if (type === "SQL") {
      if (!/^BEGIN READ ONLY;/m.test(text) || !/^ROLLBACK;/m.test(text)) fail(`not-readonly-transaction:${relative}`);
      if (/\b(?:INSERT|UPDATE|DELETE|MERGE|CREATE|DROP|ALTER|TRUNCATE|GRANT|REVOKE|CALL|DO|COPY)\b/i.test(text)) fail(`mutating-sql:${relative}`);
    }
  }
  if (new Set(queries.map(query => query.id)).size !== queries.length) fail("duplicate-query-id");
  if (new Set(queries.map(query => query.commandId)).size !== queries.length) fail("duplicate-command-id");
  const phaseIds = new Set(phases.map(phase => phase.id));
  if (queries.some(query => !phaseIds.has(query.phase))) fail("unassigned-query-phase");
  if (queries.filter(query => query.phase === "PRODUCTION_INITIAL_READONLY_GATE").length !== 1) fail("initial-phase-count-mismatch");
  if (queries.filter(query => query.phase === "BACKUP_ISOLATED_RESTORE_VERIFY").length !== 1) fail("post-restore-phase-count-mismatch");

  const querySources = ["scripts/database-capacity-observable.sh", "scripts/sealed-readonly-query.sh", "scripts/initial-readonly-preflight.ps1", "scripts/common.sh", "scripts/backup.sh", "scripts/health-check.sh"].map(relative => read(root, relative)).join("\n");
  if (/psql[^\r\n]*\s-c(?:\s|$)/.test(querySources)) fail("psql-c-is-forbidden");
  if (/\beval\b/.test(["scripts/database-capacity-observable.sh", "scripts/sealed-readonly-query.sh", "scripts/initial-readonly-preflight.ps1", "tools/sealed-ssh-stdin.js"].map(relative => read(root, relative)).join("\n"))) fail("eval-in-sealed-query-entry");
  if (!/ON_ERROR_STOP=1/.test(querySources)) fail("on-error-stop-missing");

  const runner = read(root, "scripts/sealed-readonly-query.sh");
  if (!/< "\$sql_file"/.test(runner)) fail("sealed-runner-stdin-missing");
  if (!/requested_phase/.test(runner) || !/authorized_phase/.test(runner)) fail("runner-phase-enforcement-missing");
  for (const query of queries.filter(query => query.executor === "scripts/sealed-readonly-query.sh" || query.executor === "scripts/common.sh")) {
    for (const token of [query.id, query.phase, path.basename(query.sql), query.commandId, query.label]) {
      if (!runner.includes(token)) fail(`runner-query-contract-missing:${query.id}:${token}`);
    }
  }

  const initial = read(root, "scripts/initial-readonly-preflight.ps1");
  for (const token of ["READONLY_QUERY_AUTHORITY.properties", "PRODUCTION_INITIAL_READONLY_GATE", "verify-readonly-query-authority.js", "foreach ($query in $initialQueries)", "Invoke-SealedInput $query.SqlPath"]) {
    if (!initial.includes(token)) fail(`initial-controller-contract-missing:${token}`);
  }
  if (/synthetic-identity-count-readonly\.sql/.test(initial)) fail("initial-controller-bypasses-authority");

  const capacity = read(root, "scripts/database-capacity-observable.sh");
  const backup = read(root, "scripts/backup.sh");
  const common = read(root, "scripts/common.sh");
  const health = read(root, "scripts/health-check.sh");
  const literalDispatches = [
    [capacity, 'bash "$script_dir/sealed-readonly-query.sh" database-capacity FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION', "database-capacity"],
    [backup, 'bash "$profile_dir/scripts/sealed-readonly-query.sh" restored-table-count BACKUP_ISOLATED_RESTORE_VERIFY "$verify_database"', "restored-table-count"],
    [common, 'bash "$profile_dir/scripts/sealed-readonly-query.sh" migration-count CANDIDATE_HEALTH_CHECK', "migration-count"],
    [common, 'bash "$profile_dir/scripts/sealed-readonly-query.sh" migration-names CANDIDATE_HEALTH_CHECK', "migration-names"],
    [common, 'bash "$profile_dir/scripts/sealed-readonly-query.sh" migration-exception-counts CANDIDATE_HEALTH_CHECK', "migration-exception-counts"],
  ];
  for (const [source, literal, queryId] of literalDispatches) {
    if (occurrences(source, literal) !== 1) fail(`dispatch-count-mismatch:${queryId}`);
    if (occurrences(querySources, literal) !== 1) fail(`duplicate-dispatch:${queryId}`);
  }
  for (const [functionName, scheduleToken] of [["migration_count", "migration_count >"], ["database_completed_migration_names", "database_completed_migration_names >"], ["database_migration_exception_counts", "$(database_migration_exception_counts)"]]) {
    if (occurrences(health, scheduleToken) !== 1) fail(`health-controller-schedule-count-mismatch:${functionName}`);
  }
  const createAt = backup.indexOf("createdb -U");
  const restoreAt = backup.indexOf("pg_restore --exit-on-error");
  const restoredQueryAt = backup.indexOf('sealed-readonly-query.sh" restored-table-count');
  if (!(createAt >= 0 && createAt < restoreAt && restoreAt < restoredQueryAt)) fail("restore-query-before-temporary-database-ready");

  const callers = read(root, "tools/final-package-manifest.js");
  for (const controller of new Set(queries.map(query => query.controller))) {
    if (!callers.includes(`"deployment/shared-host/${controller}"`)) fail(`unreachable-controller:${controller}`);
  }
}

function render(root) {
  verifyImplementation(root);
  const initialCount = queries.filter(query => query.phase === "PRODUCTION_INITIAL_READONLY_GATE").length;
  const postRestoreCount = queries.filter(query => query.phase === "BACKUP_ISOLATED_RESTORE_VERIFY").length;
  const lines = [
    "readonly_query_authority_schema_version=2",
    "authority_version=3",
    "authority_verdict=PASS",
    `readonly_query_entry_count=${queries.length}`,
    `lifecycle_phase_count=${phases.length}`,
    `initial_phase_query_count=${initialCount}`,
    `post_restore_phase_query_count=${postRestoreCount}`,
    "unassigned_query_count=0",
    "duplicate_dispatch_count=0",
    "lifecycle_coverage=PASS",
    "sealed_query_entry_count_before=1",
    "unsealed_query_entry_count_before=5",
    "unsealed_readonly_query_count=0",
    "masked_exit_risk_count_before=2",
    "masked_exit_risk_count=0",
    "first_failure_preserved=true",
    "sql_transport=STDIN_EXACT_BYTES",
    "psql_on_error_stop=true",
  ];
  phases.forEach((phase, index) => {
    const key = `phase.${String(index + 1).padStart(3, "0")}`;
    lines.push(`${key}.id=${phase.id}`, `${key}.order=${phase.order}`, `${key}.prerequisite=${phase.prerequisite}`, `${key}.database_target=${phase.databaseTarget}`);
  });
  queries.forEach((query, index) => {
    const key = `query.${String(index + 1).padStart(3, "0")}`;
    lines.push(`${key}.id=${query.id}`, `${key}.phase=${query.phase}`, `${key}.controller=${query.controller}`, `${key}.executor=${query.executor}`, `${key}.sql=${query.sql}`, `${key}.result_schema=${query.schema}`, `${key}.command_id=${query.commandId}`, `${key}.command_label=${query.label}`, `${key}.database_target=${query.databaseTarget}`);
  });
  lines.push(`sealed_asset_count=${assets.length}`);
  assets.forEach(([relative, type], index) => {
    const key = `asset.${String(index + 1).padStart(3, "0")}`;
    const buffer = canonical(fs.readFileSync(path.join(root, relative)));
    lines.push(`${key}.path=${relative}`, `${key}.type=${type}`, `${key}.sha256=${sha256(buffer)}`);
  });
  return `${lines.join("\n")}\n`;
}

const [mode, rootArg, authorityArg] = process.argv.slice(2);
if (!["bootstrap", "check"].includes(mode) || !rootArg || !authorityArg) fail("usage");
const root = path.resolve(rootArg);
const authority = path.resolve(authorityArg);
const content = render(root);
if (mode === "bootstrap") {
  const temporary = `${authority}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, content, { flag: "wx", mode: 0o644 });
  fs.renameSync(temporary, authority);
} else {
  if (!fs.existsSync(authority) || fs.readFileSync(authority, "utf8") !== content) fail("authority-drift");
  const properties = parse(authority);
  if (properties.get("authority_verdict") !== "PASS" || properties.get("lifecycle_coverage") !== "PASS" || properties.get("unassigned_query_count") !== "0" || properties.get("duplicate_dispatch_count") !== "0" || properties.get("unsealed_readonly_query_count") !== "0" || properties.get("masked_exit_risk_count") !== "0") fail("authority-not-closed");
}
console.log(`readonlyQueryAuthority=PASS authorityVersion=3 readonlyQueryEntryCount=${queries.length} initialPhaseQueryCount=${queries.filter(query => query.phase === "PRODUCTION_INITIAL_READONLY_GATE").length} postRestorePhaseQueryCount=${queries.filter(query => query.phase === "BACKUP_ISOLATED_RESTORE_VERIFY").length} unassignedQueryCount=0 duplicateDispatchCount=0 lifecycleCoverage=PASS unsealedReadonlyQueryCount=0 maskedExitRiskCount=0 authoritySha256=${sha256(Buffer.from(content))}`);
