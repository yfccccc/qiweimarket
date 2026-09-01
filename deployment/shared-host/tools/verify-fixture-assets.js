#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

function fail(message) {
  console.error(`fixtureAssetVerification=FAIL reason=${message}`);
  process.exit(2);
}

function properties(file) {
  const result = new Map();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line) continue;
    const offset = line.indexOf("=");
    if (offset < 1 || result.has(line.slice(0, offset))) fail("authority-format");
    result.set(line.slice(0, offset), line.slice(offset + 1));
  }
  return result;
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function safeAsset(profileRoot, relative) {
  if (!relative || path.isAbsolute(relative) || relative.includes("\\") || relative.split("/").includes("..")) fail("unsafe-asset-path");
  const root = fs.realpathSync(profileRoot);
  const candidate = path.resolve(root, ...relative.split("/"));
  if (!candidate.startsWith(`${root}${path.sep}`)) fail("asset-outside-package");
  const stat = fs.lstatSync(candidate);
  if (stat.isSymbolicLink() || !stat.isFile() || stat.size === 0) fail("unsafe-asset-type");
  if (fs.realpathSync(candidate) !== candidate) fail("asset-symlink-component");
  return candidate;
}

function requireProperty(values, key, pattern) {
  const value = values.get(key);
  if (!value || (pattern && !pattern.test(value))) fail(`invalid-${key}`);
  return value;
}

function main() {
  const profileIndex = process.argv.indexOf("--profile-root");
  const authorityIndex = process.argv.indexOf("--authority");
  if (profileIndex < 0 || authorityIndex < 0 || !process.argv[profileIndex + 1] || !process.argv[authorityIndex + 1]) fail("usage");
  const profileRoot = path.resolve(process.argv[profileIndex + 1]);
  const authorityFile = path.resolve(process.argv[authorityIndex + 1]);
  if (fs.lstatSync(authorityFile).isSymbolicLink()) fail("authority-symlink");
  if (fs.realpathSync(authorityFile) !== path.join(fs.realpathSync(profileRoot), "fixtures", "FIXTURE_ASSET_AUTHORITY.properties")) fail("authority-not-embedded");
  const authority = properties(authorityFile);
  assert.equal(requireProperty(authority, "fixture_schema_version"), "1");
  assert.equal(requireProperty(authority, "fixture_version"), "rc13-production-gate-v1");
  assert.equal(requireProperty(authority, "fixture_source_mode"), "EMBEDDED_SEALED");
  assert.equal(requireProperty(authority, "fixture_contains_secrets"), "false");
  assert.equal(requireProperty(authority, "fixture_external_send_enabled"), "false");
  assert.equal(requireProperty(authority, "fixture_cleanup_contract"), "TRANSACTIONAL_DELETE_AND_ZERO_COUNT");
  assert.equal(requireProperty(authority, "fixture_authority_verdict"), "PASS");
  const assets = ["template", "schema", "renderer", "runner"].map(kind => {
    const relative = requireProperty(authority, `fixture_${kind}_path`);
    const expected = requireProperty(authority, `fixture_${kind}_sha256`, /^[a-f0-9]{64}$/);
    const file = safeAsset(profileRoot, relative);
    const actual = sha256(file);
    if (actual !== expected) fail(`${kind}-hash-mismatch-expected-${expected}-actual-${actual}`);
    return { file, kind, relative, sha256: expected };
  });
  const template = JSON.parse(fs.readFileSync(assets.find(asset => asset.kind === "template").file, "utf8"));
  const schema = JSON.parse(fs.readFileSync(assets.find(asset => asset.kind === "schema").file, "utf8"));
  if (schema.$schema !== "https://json-schema.org/draft/2020-12/schema" || schema.type !== "object") fail("schema-contract");
  if (template.schema_version !== 1 || template.fixture_version !== "rc13-production-gate-v1") fail("template-identity");
  if (template.synthetic !== true || template.external_send_enabled !== false) fail("template-safety");
  if (template.window_binding !== "{{CHANGE_WINDOW_ID}}") fail("template-window-placeholder");
  const text = JSON.stringify(template);
  const placeholders = [...text.matchAll(/\{\{([A-Z_]+)\}\}/g)].map(match => match[1]);
  if ([...new Set(placeholders)].sort().join(",") !== "CHANGE_WINDOW_ID,FIXTURE_SUFFIX") fail("template-placeholder-set");
  if (/(?:ghp_|github_pat_|-----BEGIN|postgres(?:ql)?:\/\/|Bearer\s)/i.test(text)) fail("template-secret");
  const emails = template.tenants.flatMap(tenant => tenant.users.map(user => user.email.replace("{{FIXTURE_SUFFIX}}", "synthetic-placeholder")));
  if (emails.some(email => !/^[^@]+@example\.invalid$/.test(email))) fail("template-email-domain");
  console.log(`fixtureAssetVerification=PASS assets=${assets.length} fixtureVersion=rc13-production-gate-v1 sourceMode=EMBEDDED_SEALED externalFixtureSourceRequired=false containsSecrets=false externalSendEnabled=false authoritySha256=${sha256(authorityFile)}`);
}

if (require.main === module) main();

module.exports = { properties, safeAsset, sha256 };
