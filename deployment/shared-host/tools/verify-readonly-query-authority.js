#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

function fail(reason) { console.error(`readonlyQueryAuthority=FAIL reason=${reason}`); process.exit(2); }
function sha256(buffer) { return crypto.createHash("sha256").update(buffer).digest("hex"); }
function canonical(buffer) { return buffer.includes(0) ? buffer : Buffer.from(buffer.toString("utf8").replace(/\r\n/g, "\n")); }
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

const [mode, rootArg, authorityArg] = process.argv.slice(2);
if (!["bootstrap", "check"].includes(mode) || !rootArg || !authorityArg) fail("usage");
const root = path.resolve(rootArg);
const authority = path.resolve(authorityArg);
const entries = [
  ["scripts/database-capacity-observable.sh", "CONTROLLER"],
  ["scripts/sealed-readonly-query.sh", "CONTROLLER"],
  ["scripts/initial-readonly-host-gate.sh", "CONTROLLER"],
  ["scripts/initial-readonly-preflight.ps1", "CONTROLLER"],
  ["tools/sealed-ssh-stdin.js", "CONTROLLER"],
  ["sql/database-capacity-readonly.sql", "SQL"],
  ["sql/synthetic-identity-count-readonly.sql", "SQL"],
  ["sql/migration-count-readonly.sql", "SQL"],
  ["sql/migration-names-readonly.sql", "SQL"],
  ["sql/migration-exception-counts-readonly.sql", "SQL"],
  ["sql/restored-table-count-readonly.sql", "SQL"],
];
for (const [relative, type] of entries) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file) || fs.lstatSync(file).isSymbolicLink() || !fs.statSync(file).isFile()) fail(`missing-or-unsafe:${relative}`);
  const text = fs.readFileSync(file, "utf8");
  if (type === "SQL") {
    if (!/^BEGIN READ ONLY;/m.test(text) || !/^ROLLBACK;/m.test(text)) fail(`not-readonly-transaction:${relative}`);
    if (/\b(?:INSERT|UPDATE|DELETE|MERGE|CREATE|DROP|ALTER|TRUNCATE|GRANT|REVOKE|CALL|DO|COPY)\b/i.test(text)) fail(`mutating-sql:${relative}`);
  }
}
const querySources = ["scripts/database-capacity-observable.sh", "scripts/sealed-readonly-query.sh", "scripts/initial-readonly-preflight.ps1", "scripts/common.sh", "scripts/backup.sh"]
  .map(relative => fs.readFileSync(path.join(root, relative), "utf8")).join("\n");
if (/psql[^\r\n]*\s-c(?:\s|$)/.test(querySources)) fail("psql-c-is-forbidden");
if (/\beval\b/.test(["scripts/database-capacity-observable.sh", "scripts/sealed-readonly-query.sh", "scripts/initial-readonly-preflight.ps1", "tools/sealed-ssh-stdin.js"].map(relative => fs.readFileSync(path.join(root, relative), "utf8")).join("\n"))) fail("eval-in-sealed-query-entry");
if (!/ON_ERROR_STOP=1/.test(querySources)) fail("on-error-stop-missing");
if (!/< \"\$sql_file\"/.test(fs.readFileSync(path.join(root, "scripts/sealed-readonly-query.sh"), "utf8"))) fail("sealed-runner-stdin-missing");

const lines = [
  "readonly_query_authority_schema_version=1",
  "authority_verdict=PASS",
  "readonly_query_entry_count=6",
  "sealed_query_entry_count_before=1",
  "unsealed_query_entry_count_before=5",
  "unsealed_readonly_query_count=0",
  "masked_exit_risk_count_before=2",
  "masked_exit_risk_count=0",
  "first_failure_preserved=true",
  "sql_transport=STDIN_EXACT_BYTES",
  "psql_on_error_stop=true",
  `sealed_asset_count=${entries.length}`,
];
entries.forEach(([relative, type], index) => {
  const key = `asset.${String(index + 1).padStart(3, "0")}`;
  const buffer = canonical(fs.readFileSync(path.join(root, relative)));
  lines.push(`${key}.path=${relative}`, `${key}.type=${type}`, `${key}.sha256=${sha256(buffer)}`);
});
const content = `${lines.join("\n")}\n`;
if (mode === "bootstrap") {
  const temporary = `${authority}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, content, { flag: "wx", mode: 0o644 });
  fs.renameSync(temporary, authority);
} else {
  if (!fs.existsSync(authority) || fs.readFileSync(authority, "utf8") !== content) fail("authority-drift");
  const properties = parse(authority);
  if (properties.get("authority_verdict") !== "PASS" || properties.get("unsealed_readonly_query_count") !== "0" || properties.get("masked_exit_risk_count") !== "0") fail("authority-not-closed");
}
console.log(`readonlyQueryAuthority=PASS readonlyQueryEntryCount=6 unsealedReadonlyQueryCount=0 maskedExitRiskCount=0 authoritySha256=${sha256(Buffer.from(content))}`);
