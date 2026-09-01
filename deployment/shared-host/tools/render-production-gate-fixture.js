#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

function fail(message) {
  console.error(`fixtureRenderer=FAIL reason=${message}`);
  process.exit(2);
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  }
  return value;
}

function stableBuffer(value) {
  return Buffer.from(`${JSON.stringify(stable(value), null, 2)}\n`, "utf8");
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function parseArgs(values) {
  const result = new Map();
  for (let index = 0; index < values.length; index += 2) {
    const key = values[index];
    const value = values[index + 1];
    if (!key?.startsWith("--") || value === undefined || result.has(key)) fail("invalid-arguments");
    result.set(key, value);
  }
  for (const key of ["--template", "--schema", "--change-window-id", "--output", "--metadata"]) {
    if (!result.has(key)) fail(`missing-${key.slice(2)}`);
  }
  return result;
}

function assertInstance(instance, changeWindowId) {
  if (instance.schema_version !== 1 || instance.fixture_version !== "rc13-production-gate-v1") fail("identity");
  if (instance.synthetic !== true || instance.external_send_enabled !== false) fail("safety-boundary");
  if (instance.window_binding !== changeWindowId) fail("window-binding");
  if (!Array.isArray(instance.tenants) || instance.tenants.length !== 2) fail("tenant-count");
  const keys = instance.tenants.map(tenant => tenant.key).sort().join(",");
  if (keys !== "a,b") fail("tenant-keys");
  const serialized = JSON.stringify(instance);
  if (/\{\{[^}]+\}\}/.test(serialized)) fail("unresolved-placeholder");
  if (/(?:authorization|cookie|token|password|secret|postgres(?:ql)?:\/\/)/i.test(serialized)) fail("secret-class");
  const emails = instance.tenants.flatMap(tenant => tenant.users.map(user => user.email));
  if (emails.length !== 3 || emails.some(email => !/^[^@]+@example\.invalid$/.test(email))) fail("email-domain");
  const ids = instance.tenants.flatMap(tenant => [tenant.enterprise.id, tenant.business_pack.id, tenant.customer.id, ...tenant.users.map(user => user.id)]);
  if (ids.some(id => !/^rc13-synthetic-[a-f0-9]{16}-/.test(id))) fail("synthetic-marker");
  if (new Set(ids).size !== ids.length || new Set(emails).size !== emails.length) fail("duplicate-identity");
  if (instance.cleanup?.expected_remaining !== 0) fail("cleanup-contract");
  const order = instance.cleanup?.delete_order?.join(",");
  if (order !== "battle_records,users,customers,business_packs,enterprises") fail("cleanup-order");
}

function atomicWrite(file, buffer) {
  const target = path.resolve(file);
  const temporary = `${target}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, buffer, { flag: "wx", mode: 0o600 });
  fs.renameSync(temporary, target);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const changeWindowId = args.get("--change-window-id");
  if (!/^[A-Za-z0-9][A-Za-z0-9._+-]{7,80}$/.test(changeWindowId)) fail("invalid-change-window-id");
  const templateFile = path.resolve(args.get("--template"));
  const schemaFile = path.resolve(args.get("--schema"));
  const templateBuffer = fs.readFileSync(templateFile);
  const schemaBuffer = fs.readFileSync(schemaFile);
  const template = JSON.parse(templateBuffer.toString("utf8"));
  JSON.parse(schemaBuffer.toString("utf8"));
  if (!templateBuffer.equals(stableBuffer(template)) || !schemaBuffer.equals(stableBuffer(JSON.parse(schemaBuffer)))) fail("noncanonical-json");
  const suffix = `synthetic-${sha256(Buffer.from(changeWindowId, "utf8")).slice(0, 16)}`;
  const renderedText = JSON.stringify(template)
    .replaceAll("{{CHANGE_WINDOW_ID}}", changeWindowId)
    .replaceAll("{{FIXTURE_SUFFIX}}", suffix);
  const instance = JSON.parse(renderedText);
  assertInstance(instance, changeWindowId);
  const instanceBuffer = stableBuffer(instance);
  const instanceSha = sha256(instanceBuffer);
  atomicWrite(args.get("--output"), instanceBuffer);
  atomicWrite(args.get("--metadata"), Buffer.from([
    "fixture_instance_schema_version=1",
    `change_window_id=${changeWindowId}`,
    `fixture_suffix=${suffix}`,
    `fixture_instance_path=${path.basename(args.get("--output"))}`,
    `fixture_instance_sha256=${instanceSha}`,
    "fixture_contains_secrets=false",
    "fixture_external_send_enabled=false",
    "fixture_instance_verdict=PASS",
    "",
  ].join("\n"), "utf8"));
  console.log(`fixtureRenderer=PASS changeWindowId=${changeWindowId} fixtureSuffix=${suffix} fixtureInstanceSha256=${instanceSha} containsSecrets=false externalSendEnabled=false`);
}

if (require.main === module) main();

module.exports = { assertInstance, main, sha256, stable, stableBuffer };
