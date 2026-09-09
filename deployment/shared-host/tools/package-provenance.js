"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { verifyApplicationIdentity } = require("./verify-release-manifest-authority");

function fail(message) {
  console.error(message);
  process.exit(2);
}

function parseProperties(file) {
  const properties = new Map();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line) continue;
    const offset = line.indexOf("=");
    if (offset < 1) fail(`invalid properties line: ${line}`);
    const key = line.slice(0, offset);
    if (properties.has(key)) fail(`duplicate property: ${key}`);
    properties.set(key, line.slice(offset + 1));
  }
  return properties;
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function canonicalTextSha256(file) {
  const buffer = fs.readFileSync(file);
  return sha256(buffer.includes(0) ? buffer : Buffer.from(buffer.toString("utf8").replace(/\r\n/g, "\n"), "utf8"));
}

function provenanceManifestKey(manifest) {
  const count = Number(manifest.get("file_count"));
  for (let index = 1; index <= count; index += 1) {
    const key = `file.${String(index).padStart(3, "0")}`;
    if (manifest.get(`${key}.path`) === "PACKAGE_PROVENANCE.properties") return key;
  }
  fail("PACKAGE_PROVENANCE.properties missing from manifest");
}

function canonicalManifestBuffer(manifestFile) {
  const manifest = parseProperties(manifestFile);
  const key = provenanceManifestKey(manifest);
  const lines = fs.readFileSync(manifestFile, "utf8").trimEnd().split(/\r?\n/);
  const shaLine = `${key}.sha256=`;
  const normalized = lines.map(line => line.startsWith(shaLine) ? `${shaLine}${"0".repeat(64)}` : line);
  return Buffer.from(`${normalized.join("\n")}\n`, "utf8");
}

function requireIdentity(identity, key, pattern) {
  const value = identity.get(key);
  if (!value || (pattern && !pattern.test(value))) fail(`invalid identity property: ${key}`);
  return value;
}

function writeAtomic(file, content) {
  const temporary = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, content, { mode: 0o644, flag: "wx" });
  fs.renameSync(temporary, file);
}

function render(values) {
  return `${[
    "provenance_schema_version=2",
    `repository=${values.repository}`,
    `wrapper_source_commit=${values.wrapperCommit}`,
    `wrapper_source_ref=${values.wrapperRef}`,
    `application_commit=${values.applicationCommit}`,
    `application_tag=${values.applicationTag}`,
    `application_release=${values.applicationRelease}`,
    `application_image_digest=${values.imageDigest}`,
    `application_image_platform=${values.imagePlatform}`,
    `application_image_user=${values.imageUser}`,
    `build_tool_commit=${values.wrapperCommit}`,
    `source_date_epoch=${values.sourceDateEpoch}`,
    `archive_file_count=${values.fileCount}`,
    `archive_manifest_sha256=${values.manifestSha}`,
    `fixture_authority_sha256=${values.fixtureAuthoritySha}`,
    `runtime_dependency_lock_sha256=${values.runtimeDependencyLockSha}`,
    `release_manifest_identity_authority_sha256=${values.releaseManifestAuthoritySha}`,
    `external_identity_object_lock_sha256=${values.externalIdentityLockSha}`,
  ].join("\n")}\n`;
}

const [command, ...args] = process.argv.slice(2);
if (command === "create") {
  const [identityArg, fixtureAuthorityArg, runtimeDependencyLockArg, releaseManifestAuthorityArg, externalIdentityLockArg, outputArg, wrapperCommit, wrapperRef, sourceDateEpoch, fileCount] = args;
  if (!identityArg || !fixtureAuthorityArg || !runtimeDependencyLockArg || !releaseManifestAuthorityArg || !externalIdentityLockArg || !outputArg || !wrapperCommit || !wrapperRef || !sourceDateEpoch || !fileCount) {
    fail("usage: package-provenance.js create <identity> <fixture-authority> <runtime-lock> <release-manifest-authority> <external-identity-lock> <output> <wrapper-commit> <wrapper-ref> <source-date-epoch> <file-count>");
  }
  if (!/^[a-f0-9]{40}$/.test(wrapperCommit)) fail("wrapper commit must be 40 lowercase hex characters");
  if (!/^\d+$/.test(sourceDateEpoch) || !/^\d+$/.test(fileCount)) fail("invalid numeric provenance field");
  const identity = parseProperties(path.resolve(identityArg));
  if (requireIdentity(identity, "identity_verdict") !== "PASS") fail("identity authority is not PASS");
  verifyApplicationIdentity(identity);
  const commits = ["tag_commit", "release_manifest_commit", "oci_revision"].map(key => requireIdentity(identity, key, /^[a-f0-9]{40}$/));
  if (new Set(commits).size !== 1) fail("identity authority commit mismatch");
  const digest = requireIdentity(identity, "image_digest", /^sha256:[a-f0-9]{64}$/);
  if (digest !== requireIdentity(identity, "registry_digest", /^sha256:[a-f0-9]{64}$/)) fail("identity authority digest mismatch");
  const output = path.resolve(outputArg);
  const fixtureAuthorityFile = path.resolve(fixtureAuthorityArg);
  const fixtureAuthority = parseProperties(fixtureAuthorityFile);
  if (requireIdentity(fixtureAuthority, "fixture_authority_verdict") !== "PASS" || requireIdentity(fixtureAuthority, "fixture_source_mode") !== "EMBEDDED_SEALED") fail("fixture authority is not sealed PASS");
  const runtimeDependencyLockFile = path.resolve(runtimeDependencyLockArg);
  const runtimeDependencyLock = parseProperties(runtimeDependencyLockFile);
  if (requireIdentity(runtimeDependencyLock, "forbidden_unsealed_external_input_count") !== "0" || requireIdentity(runtimeDependencyLock, "unknown_runtime_dependency_count") !== "0") fail("runtime dependency lock is not closed");
  const releaseManifestAuthorityFile = path.resolve(releaseManifestAuthorityArg);
  const releaseManifestAuthority = parseProperties(releaseManifestAuthorityFile);
  if (requireIdentity(releaseManifestAuthority, "authority_verdict") !== "PASS" || requireIdentity(releaseManifestAuthority, "authority_created_from_verified_source") !== "true") fail("release manifest authority is not verified PASS");
  const externalIdentityLockFile = path.resolve(externalIdentityLockArg);
  const externalIdentityLock = parseProperties(externalIdentityLockFile);
  if (requireIdentity(externalIdentityLock, "unknown_identity_object_count") !== "0" || requireIdentity(externalIdentityLock, "cross_object_hash_comparison_count") !== "0" || requireIdentity(externalIdentityLock, "unsealed_identity_object_count") !== "0") fail("external identity object lock is not closed");
  const releaseManifestAuthoritySha = sha256(fs.readFileSync(releaseManifestAuthorityFile));
  if (requireIdentity(identity, "release_manifest_identity_authority_sha256", /^[a-f0-9]{64}$/) !== releaseManifestAuthoritySha) fail("application authority release manifest authority hash mismatch");
  if (requireIdentity(identity, "release_manifest_identity_authority_path") !== "release/RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties") fail("application authority release manifest authority path mismatch");
  writeAtomic(output, render({
    repository: requireIdentity(identity, "repository"),
    wrapperCommit,
    wrapperRef,
    applicationCommit: commits[0],
    applicationTag: requireIdentity(identity, "tag"),
    applicationRelease: requireIdentity(identity, "release_id"),
    imageDigest: digest,
    imagePlatform: requireIdentity(identity, "image_platform"),
    imageUser: requireIdentity(identity, "image_user"),
    sourceDateEpoch,
    fileCount,
    fixtureAuthoritySha: canonicalTextSha256(fixtureAuthorityFile),
    manifestSha: "0".repeat(64),
    runtimeDependencyLockSha: canonicalTextSha256(runtimeDependencyLockFile),
    releaseManifestAuthoritySha,
    externalIdentityLockSha: sha256(fs.readFileSync(externalIdentityLockFile)),
  }));
  console.log("packageProvenanceCreate=PASS");
} else if (command === "finalize") {
  const [provenanceArg, manifestArg] = args;
  if (!provenanceArg || !manifestArg) fail("usage: package-provenance.js finalize <provenance> <manifest>");
  const provenanceFile = path.resolve(provenanceArg);
  const properties = parseProperties(provenanceFile);
  const manifestSha = sha256(canonicalManifestBuffer(path.resolve(manifestArg)));
  const source = fs.readFileSync(provenanceFile, "utf8");
  if (!/^archive_manifest_sha256=[a-f0-9]{64}$/m.test(source)) fail("invalid provenance manifest hash field");
  writeAtomic(provenanceFile, source.replace(/^archive_manifest_sha256=[a-f0-9]{64}$/m, `archive_manifest_sha256=${manifestSha}`));
  console.log(`packageProvenanceFinalize=PASS archive_manifest_sha256=${manifestSha}`);
} else if (command === "canonical-manifest-sha256") {
  if (args.length !== 1) fail("usage: package-provenance.js canonical-manifest-sha256 <manifest>");
  console.log(sha256(canonicalManifestBuffer(path.resolve(args[0]))));
} else {
  fail("package-provenance.js command must be create, finalize, or canonical-manifest-sha256");
}

module.exports = { canonicalManifestBuffer, parseProperties, provenanceManifestKey, sha256 };
