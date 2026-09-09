"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { verifyApplicationIdentity, verifyRuntimeIdentity } = require("./verify-release-manifest-authority");

function parseArgs(args) {
  const result = new Map();
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    const value = args[index + 1];
    if (!key?.startsWith("--") || value === undefined || result.has(key)) throw new Error(`invalid argument: ${key || "<missing>"}`);
    result.set(key, value);
  }
  for (const key of ["--archive", "--manifest", "--expected-wrapper-commit", "--expected-application-commit", "--expected-image-digest"]) {
    if (!result.has(key)) throw new Error(`missing argument: ${key}`);
  }
  return result;
}

function parseProperties(file) {
  const result = new Map();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line) continue;
    const offset = line.indexOf("=");
    assert.ok(offset > 0, `invalid properties line in ${path.basename(file)}`);
    const key = line.slice(0, offset);
    assert.equal(result.has(key), false, `duplicate property ${key}`);
    result.set(key, line.slice(offset + 1));
  }
  return result;
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function symbolicMode(mode) {
  let value = 0;
  for (const [index, token] of [...mode.slice(1)].entries()) {
    if (token === "r") value |= 4 << (6 - Math.floor(index / 3) * 3);
    if (token === "w") value |= 2 << (6 - Math.floor(index / 3) * 3);
    if (token === "x" || token === "s" || token === "t") value |= 1 << (6 - Math.floor(index / 3) * 3);
  }
  return value.toString(8).padStart(4, "0");
}

function tarChildPath(file) {
  if (process.platform !== "win32" || !process.env.MSYSTEM) return file;
  const normalized = path.resolve(file).replace(/\\/g, "/");
  return `/${normalized[0].toLowerCase()}${normalized.slice(2)}`;
}

function archiveHeaders(archive) {
  const listing = spawnSync("tar", ["--numeric-owner", "-tvzf", tarChildPath(archive)], { encoding: "utf8" });
  assert.equal(listing.status, 0, listing.stderr || "tar listing failed");
  const headers = new Map();
  for (const line of listing.stdout.split(/\r?\n/).filter(Boolean)) {
    const pathMatch = line.match(/(marketclaw-final-package\/.*)$/);
    assert.ok(pathMatch, `unparsed archive path: ${line}`);
    const member = pathMatch[1];
    if (member.endsWith("/")) continue;
    const tokens = line.slice(0, pathMatch.index).trim().split(/\s+/);
    const mode = tokens[0];
    assert.match(mode, /^-[rwxStTs-]{9}$/);
    let owner;
    let group;
    let size;
    if (/^\d+\/\d+$/.test(tokens[1])) {
      [owner, group] = tokens[1].split("/");
      size = tokens[2];
    } else {
      assert.ok(tokens.length >= 5, `unparsed archive header: ${line}`);
      owner = tokens[2];
      group = tokens[3];
      size = tokens[4];
    }
    headers.set(member, { mode: symbolicMode(mode), owner: `${owner}:${group}`, size: Number(size) });
  }
  return headers;
}

function canonicalManifestSha(manifestFile, manifest) {
  const count = Number(manifest.get("file_count"));
  let provenanceKey;
  for (let index = 1; index <= count; index += 1) {
    const key = `file.${String(index).padStart(3, "0")}`;
    if (manifest.get(`${key}.path`) === "PACKAGE_PROVENANCE.properties") provenanceKey = key;
  }
  assert.ok(provenanceKey, "provenance absent from manifest");
  const prefix = `${provenanceKey}.sha256=`;
  const lines = fs.readFileSync(manifestFile, "utf8").trimEnd().split(/\r?\n/)
    .map(line => line.startsWith(prefix) ? `${prefix}${"0".repeat(64)}` : line);
  return sha256(Buffer.from(`${lines.join("\n")}\n`, "utf8"));
}

function required(properties, key, pattern) {
  const value = properties.get(key);
  assert.ok(value, `missing property ${key}`);
  if (pattern) assert.match(value, pattern, `invalid property ${key}`);
  return value;
}

const args = parseArgs(process.argv.slice(2));
if (process.env.MARKETCLAW_PACKAGE_INJECT_FAILURE === "validator-nonzero") {
  console.error("injected validator child failure");
  process.exit(86);
}

const archive = path.resolve(args.get("--archive"));
const manifestFile = path.resolve(args.get("--manifest"));
const expectedWrapper = args.get("--expected-wrapper-commit");
const expectedApplication = args.get("--expected-application-commit");
const expectedDigest = args.get("--expected-image-digest");
assert.match(expectedWrapper, /^[a-f0-9]{40}$/);
assert.match(expectedApplication, /^[a-f0-9]{40}$/);
assert.match(expectedDigest, /^sha256:[a-f0-9]{64}$/);
assert.ok(fs.statSync(archive).isFile());
assert.ok(fs.statSync(manifestFile).isFile());

const manifest = parseProperties(manifestFile);
const count = Number(required(manifest, "file_count", /^\d+$/));
assert.ok(Number.isInteger(count) && count > 0);
assert.equal(required(manifest, "expected_owner"), "root:root");
const headers = archiveHeaders(archive);
assert.equal(headers.size, count, "archive/manifest file count mismatch");

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-package-verify-"));
try {
  const extraction = spawnSync("tar", ["-xzf", tarChildPath(archive), "-C", tarChildPath(temporary)], { encoding: "utf8" });
  assert.equal(extraction.status, 0, extraction.stderr || "archive extraction failed");
  const packageRoot = path.join(temporary, "marketclaw-final-package");
  assert.ok(fs.statSync(packageRoot).isDirectory(), "required archive root missing");
  const topLevel = fs.readdirSync(temporary);
  assert.deepEqual(topLevel, ["marketclaw-final-package"], "unexpected archive root");
  for (let index = 1; index <= count; index += 1) {
    const key = `file.${String(index).padStart(3, "0")}`;
    const relative = required(manifest, `${key}.path`);
    const file = path.resolve(packageRoot, ...relative.split("/"));
    assert.ok(file.startsWith(`${packageRoot}${path.sep}`), `unsafe manifest path: ${relative}`);
    const buffer = fs.readFileSync(file);
    const header = headers.get(`marketclaw-final-package/${relative}`);
    assert.ok(header, `archive member missing: ${relative}`);
    assert.equal(buffer.length, Number(required(manifest, `${key}.size`, /^\d+$/)), `size mismatch: ${relative}`);
    assert.equal(header.size, buffer.length, `header size mismatch: ${relative}`);
    assert.equal(sha256(buffer), required(manifest, `${key}.sha256`, /^[a-f0-9]{64}$/), `hash mismatch: ${relative}`);
    assert.equal(header.mode, required(manifest, `${key}.mode`, /^0[67][0-7]{2}$/), `mode mismatch: ${relative}`);
    assert.equal(header.owner, "0:0", `owner mismatch: ${relative}`);
  }

  const provenance = parseProperties(path.join(packageRoot, "PACKAGE_PROVENANCE.properties"));
  const authority = parseProperties(path.join(packageRoot, "deployment", "shared-host", "release", "RC13_APPLICATION_IDENTITY_AUTHORITY.properties"));
  const profileRoot = path.join(packageRoot, "deployment", "shared-host");
  const fixtureAuthorityFile = path.join(profileRoot, "fixtures", "FIXTURE_ASSET_AUTHORITY.properties");
  const runtimeDependencyLockFile = path.join(profileRoot, "RUNTIME_DEPENDENCY_LOCK.properties");
  const releaseManifestAuthorityFile = path.join(profileRoot, "release", "RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties");
  const externalIdentityLockFile = path.join(profileRoot, "release", "EXTERNAL_IDENTITY_OBJECT_LOCK.properties");
  const readonlyQueryAuthorityFile = path.join(profileRoot, "READONLY_QUERY_AUTHORITY.properties");
  assert.equal(required(provenance, "provenance_schema_version"), "2");
  assert.equal(required(authority, "identity_verdict"), "PASS");
  const actualWrapper = required(provenance, "wrapper_source_commit", /^[a-f0-9]{40}$/);
  const actualApplication = required(provenance, "application_commit", /^[a-f0-9]{40}$/);
  const actualDigest = required(provenance, "application_image_digest", /^sha256:[a-f0-9]{64}$/);
  assert.equal(actualWrapper, expectedWrapper, "embedded wrapper commit mismatch");
  assert.equal(actualApplication, expectedApplication, "embedded application commit mismatch");
  assert.equal(actualDigest, expectedDigest, "embedded image digest mismatch");
  verifyApplicationIdentity(authority);
  verifyRuntimeIdentity(process.env);
  assert.equal(required(provenance, "application_tag"), required(authority, "tag"), "provenance tag mismatch");
  assert.equal(required(provenance, "application_release"), "NOT_APPLICABLE", "unexpected GitHub Release dependency");
  for (const key of ["tag_commit", "release_manifest_commit", "oci_revision"]) {
    assert.equal(required(authority, key, /^[a-f0-9]{40}$/), actualApplication, `authority ${key} mismatch`);
  }
  assert.equal(required(authority, "registry_digest", /^sha256:[a-f0-9]{64}$/), actualDigest, "authority registry digest mismatch");
  assert.equal(required(authority, "image_platform"), required(provenance, "application_image_platform"));
  assert.equal(required(authority, "image_user"), required(provenance, "application_image_user"));
  assert.equal(Number(required(provenance, "archive_file_count", /^\d+$/)), count);
  assert.equal(required(provenance, "archive_manifest_sha256", /^[a-f0-9]{64}$/), canonicalManifestSha(manifestFile, manifest), "canonical manifest hash mismatch");
  assert.equal(required(provenance, "fixture_authority_sha256", /^[a-f0-9]{64}$/), sha256(fs.readFileSync(fixtureAuthorityFile)), "fixture authority provenance mismatch");
  assert.equal(required(provenance, "runtime_dependency_lock_sha256", /^[a-f0-9]{64}$/), sha256(fs.readFileSync(runtimeDependencyLockFile)), "runtime dependency lock provenance mismatch");
  const releaseManifestAuthoritySha = sha256(fs.readFileSync(releaseManifestAuthorityFile));
  assert.equal(required(provenance, "release_manifest_identity_authority_sha256", /^[a-f0-9]{64}$/), releaseManifestAuthoritySha, "release manifest authority provenance mismatch");
  assert.equal(required(provenance, "external_identity_object_lock_sha256", /^[a-f0-9]{64}$/), sha256(fs.readFileSync(externalIdentityLockFile)), "external identity lock provenance mismatch");
  assert.equal(required(authority, "release_manifest_identity_authority_path"), "release/RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties");
  assert.equal(required(authority, "release_manifest_identity_authority_sha256", /^[a-f0-9]{64}$/), releaseManifestAuthoritySha, "application/release authority binding mismatch");
  const fixtureVerification = spawnSync(process.execPath, [path.join(profileRoot, "tools", "verify-fixture-assets.js"), "--profile-root", profileRoot, "--authority", fixtureAuthorityFile], { encoding: "utf8" });
  assert.equal(fixtureVerification.status, 0, fixtureVerification.stderr || fixtureVerification.stdout || "fixture asset verification failed");
  const dependencyVerification = spawnSync(process.execPath, [path.join(profileRoot, "tools", "runtime-dependency-lock.js"), "check", profileRoot, runtimeDependencyLockFile], { encoding: "utf8" });
  assert.equal(dependencyVerification.status, 0, dependencyVerification.stderr || dependencyVerification.stdout || "runtime dependency closure failed");
  const releaseManifestVerification = spawnSync(process.execPath, [path.join(profileRoot, "tools", "verify-release-manifest-authority.js"), "--profile-root", profileRoot], { encoding: "utf8" });
  assert.equal(releaseManifestVerification.status, 0, releaseManifestVerification.stderr || releaseManifestVerification.stdout || "release manifest authority verification failed");
  const readonlyQueryVerification = spawnSync(process.execPath, [path.join(profileRoot, "tools", "verify-readonly-query-authority.js"), "check", profileRoot, readonlyQueryAuthorityFile], { encoding: "utf8" });
  assert.equal(readonlyQueryVerification.status, 0, readonlyQueryVerification.stderr || readonlyQueryVerification.stdout || "readonly query authority verification failed");
  console.log([
    "finalPackageVerification=PASS",
    `expected_wrapper_commit=${expectedWrapper}`,
    `actual_embedded_wrapper_commit=${actualWrapper}`,
    `expected_application_commit=${expectedApplication}`,
    `actual_embedded_application_commit=${actualApplication}`,
    `expected_image_digest=${expectedDigest}`,
    `actual_embedded_image_digest=${actualDigest}`,
    `files=${count}`,
    "hashes=true",
    "sizes=true",
    "archive_modes=true",
    "archive_owners=root:root",
    "provenance=true",
    "fixture_authority=true",
    "runtime_dependency_closure=true",
    "release_manifest_authority=true",
    "readonly_query_authority=true",
    "external_identity_object_lock=true",
    "external_fixture_source_required=false",
  ].join(" "));
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
