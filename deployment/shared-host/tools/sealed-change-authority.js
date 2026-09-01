#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function blocked(reason) {
  console.error(`authority_state=BLOCKED reason=${reason}`);
  process.exit(2);
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function properties(file) {
  const result = new Map();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line) continue;
    const offset = line.indexOf("=");
    if (offset < 1 || result.has(line.slice(0, offset))) blocked("invalid-properties");
    result.set(line.slice(0, offset), line.slice(offset + 1));
  }
  return result;
}

function required(values, key, pattern) {
  const value = values.get(key);
  if (!value || (pattern && !pattern.test(value))) blocked(`invalid-${key}`);
  return value;
}

function parseArgs(args) {
  if (args.shift() !== "verify") blocked("usage");
  const result = new Map();
  while (args.length) {
    const key = args.shift();
    const value = args.shift();
    if (!key?.startsWith("--") || value === undefined || result.has(key)) blocked("usage");
    result.set(key, value);
  }
  for (const key of ["--authority", "--archive", "--manifest", "--package-root", "--fixture-instance"]) if (!result.has(key)) blocked(`missing-${key.slice(2)}`);
  return result;
}

function safeEmbedded(profileRoot, relative) {
  if (!relative || path.isAbsolute(relative) || relative.includes("\\") || relative.split("/").includes("..")) blocked("unsafe-embedded-path");
  const root = fs.realpathSync(profileRoot);
  const file = path.resolve(root, ...relative.split("/"));
  if (!file.startsWith(`${root}${path.sep}`)) blocked("embedded-path-escape");
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink() || !stat.isFile() || fs.realpathSync(file) !== file) blocked("embedded-symlink-or-missing");
  return file;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const authority = properties(path.resolve(args.get("--authority")));
  if (authority.has("authority_state") || authority.has("authority_bundle_match") || authority.has("production_guard")) blocked("caller-declared-verdict-forbidden");
  const packageRoot = fs.realpathSync(path.resolve(args.get("--package-root")));
  const profileRoot = path.join(packageRoot, "deployment", "shared-host");
  const provenance = properties(path.join(packageRoot, "PACKAGE_PROVENANCE.properties"));
  const fixtureAuthorityFile = path.join(profileRoot, "fixtures", "FIXTURE_ASSET_AUTHORITY.properties");
  const fixtureAuthority = properties(fixtureAuthorityFile);
  const runtimeLockFile = path.join(profileRoot, "RUNTIME_DEPENDENCY_LOCK.properties");
  const runtimeLock = properties(runtimeLockFile);
  const releaseManifestAuthorityFile = path.join(profileRoot, "release", "RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties");
  const externalIdentityLockFile = path.join(profileRoot, "release", "EXTERNAL_IDENTITY_OBJECT_LOCK.properties");
  const instanceFile = path.resolve(args.get("--fixture-instance"));
  const instance = JSON.parse(fs.readFileSync(instanceFile, "utf8"));
  const bindings = [
    ["wrapper_commit", required(provenance, "wrapper_source_commit", /^[a-f0-9]{40}$/)],
    ["application_commit", required(provenance, "application_commit", /^[a-f0-9]{40}$/)],
    ["image_digest", required(provenance, "application_image_digest", /^sha256:[a-f0-9]{64}$/)],
    ["execution_package_sha256", sha256(path.resolve(args.get("--archive")))],
    ["execution_manifest_sha256", sha256(path.resolve(args.get("--manifest")))],
    ["fixture_template_sha256", sha256(safeEmbedded(profileRoot, required(fixtureAuthority, "fixture_template_path")))],
    ["fixture_schema_sha256", sha256(safeEmbedded(profileRoot, required(fixtureAuthority, "fixture_schema_path")))],
    ["fixture_renderer_sha256", sha256(safeEmbedded(profileRoot, required(fixtureAuthority, "fixture_renderer_path")))],
    ["fixture_instance_sha256", sha256(instanceFile)],
    ["runtime_dependency_lock_sha256", sha256(runtimeLockFile)],
    ["release_manifest_identity_authority_sha256", sha256(releaseManifestAuthorityFile)],
    ["external_identity_object_lock_sha256", sha256(externalIdentityLockFile)],
  ];
  for (const [key, actual] of bindings) if (required(authority, key) !== actual) blocked(`${key}-mismatch`);
  const changeWindowId = required(authority, "change_window_id", /^[A-Za-z0-9][A-Za-z0-9._+-]{7,80}$/);
  if (instance.window_binding !== changeWindowId || instance.synthetic !== true || instance.external_send_enabled !== false) blocked("fixture-instance-window-or-safety-mismatch");
  if (required(fixtureAuthority, "fixture_authority_verdict") !== "PASS" || required(fixtureAuthority, "fixture_source_mode") !== "EMBEDDED_SEALED") blocked("fixture-authority-not-pass");
  if (required(provenance, "fixture_authority_sha256") !== sha256(fixtureAuthorityFile)) blocked("provenance-fixture-authority-mismatch");
  if (required(provenance, "runtime_dependency_lock_sha256") !== sha256(runtimeLockFile)) blocked("provenance-runtime-lock-mismatch");
  if (required(provenance, "release_manifest_identity_authority_sha256") !== sha256(releaseManifestAuthorityFile)) blocked("provenance-release-manifest-authority-mismatch");
  if (required(provenance, "external_identity_object_lock_sha256") !== sha256(externalIdentityLockFile)) blocked("provenance-external-identity-lock-mismatch");
  if (required(runtimeLock, "forbidden_unsealed_external_input_count") !== "0" || required(runtimeLock, "unknown_runtime_dependency_count") !== "0") blocked("runtime-dependency-closure-open");
  const releaseManifestVerification = spawnSync(process.execPath, [path.join(profileRoot, "tools", "verify-release-manifest-authority.js"), "--profile-root", profileRoot], { encoding: "utf8" });
  if (releaseManifestVerification.status !== 0) blocked("release-manifest-authority-verifier-nonzero");
  const expiresAt = required(authority, "expires_at");
  const expiry = Date.parse(expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now()) blocked("authority-expired");
  console.log(`authority_state=TRANSITION_AUTHORIZED authority_bundle_match=true production_guard=PASS change_window_id=${changeWindowId} expires_at=${expiresAt} fixture_instance_sha256=${sha256(instanceFile)} release_manifest_authority=true external_identity_object_lock=true external_fixture_source_required=false`);
}

if (require.main === module) main();

module.exports = { properties, safeEmbedded, sha256 };
