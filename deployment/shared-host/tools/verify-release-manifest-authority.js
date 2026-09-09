#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const canonicalizer = require("./release-manifest-canonicalizer");

const APPROVED = Object.freeze({
  repository: "yinuocheng123-cloud/qiweimarket",
  tag: "v1.0.0",
  commit: "dab102e2127df62e17d8a2f7fb8b257538d303ac",
  tagObject: "6917134b1128248dbf3bad57ee89e90e10c67b93",
  digest: "sha256:b15da26e9e2dfcd279ff3ec680dbf07617ce014795d3966d5d6ab900b21f7fd7",
  run: "34329890228",
});

function verifyApplicationIdentity(identity) {
  exact(identity, "repository", APPROVED.repository);
  exact(identity, "tag", APPROVED.tag);
  exact(identity, "tag_type", "annotated");
  exact(identity, "tag_object_sha", APPROVED.tagObject);
  for (const key of ["tag_commit", "release_manifest_commit", "oci_revision"]) exact(identity, key, APPROVED.commit);
  for (const key of ["image_digest", "registry_digest"]) exact(identity, key, APPROVED.digest);
  exact(identity, "github_release_required", "false");
  for (const key of ["release_id", "release_commit", "release_url"]) exact(identity, key, "NOT_APPLICABLE");
}

// Standalone archive verification has no deployment environment. Production entry
// reuses this verifier and must not supply a different runtime identity.
function verifyRuntimeIdentity(env) {
  const expected = {
    MARKETCLAW_RELEASE_TAG: APPROVED.tag,
    MARKETCLAW_EXPECTED_REVISION: APPROVED.commit,
    MARKETCLAW_IMAGE_DIGEST: APPROVED.digest,
    MARKETCLAW_IMAGE: "ghcr.io/yinuocheng123-cloud/marketclaw@" + APPROVED.digest,
  };
  for (const [key, value] of Object.entries(expected)) {
    if (env[key] !== undefined && env[key] !== value) blocked("runtime-identity-" + key);
  }
}

function blocked(reason) {
  const error = new Error(reason);
  error.code = "RELEASE_MANIFEST_AUTHORITY_BLOCKED";
  throw error;
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function properties(file) {
  const values = new Map();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line) continue;
    const offset = line.indexOf("=");
    if (offset < 1) blocked(`invalid-properties:${path.basename(file)}`);
    const key = line.slice(0, offset);
    if (values.has(key)) blocked(`duplicate-property:${key}`);
    values.set(key, line.slice(offset + 1));
  }
  return values;
}

function required(values, key, pattern) {
  const value = values.get(key);
  if (!value || (pattern && !pattern.test(value))) blocked(`invalid-${key}`);
  return value;
}

function exact(values, key, expected) {
  const actual = required(values, key);
  if (actual !== expected) blocked(`${key}-mismatch`);
  return actual;
}

function parseArgs(values) {
  const accepted = new Set(["--profile-root", "--authority", "--archive"]);
  const result = new Map();
  for (let index = 0; index < values.length; index += 2) {
    const key = values[index];
    const value = values[index + 1];
    if (!accepted.has(key) || value === undefined || result.has(key)) blocked("arguments");
    result.set(key, value);
  }
  if (!result.has("--profile-root")) blocked("missing-profile-root");
  return result;
}

function safeFile(profileRoot, relative) {
  if (!relative || path.isAbsolute(relative) || relative.includes("\\") || relative.split("/").includes("..")) blocked("unsafe-embedded-path");
  const root = fs.realpathSync(profileRoot);
  const file = path.resolve(root, ...relative.split("/"));
  if (!file.startsWith(`${root}${path.sep}`)) blocked("embedded-path-escape");
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch {
    blocked(`embedded-file-missing:${relative}`);
  }
  if (stat.isSymbolicLink() || !stat.isFile() || fs.realpathSync(file) !== file) blocked(`embedded-file-not-regular:${relative}`);
  return file;
}

function jsonFile(file) {
  return canonicalizer.strictJson(fs.readFileSync(file));
}

function verifyEvidence(profileRoot, authority) {
  const evidenceFile = safeFile(profileRoot, required(authority, "download_evidence_path"));
  const raw = fs.readFileSync(evidenceFile);
  exact(authority, "download_evidence_sha256", sha256(raw));
  const evidence = canonicalizer.strictJson(raw);
  if (evidence.evidence_schema_version !== 1 || evidence.repository !== required(authority, "repository")) blocked("download-evidence-identity");
  const bindings = [
    ["source_object_kind", "source_object_kind"],
    ["workflow_run_id", "workflow_run_id"],
    ["workflow_artifact_id", "workflow_artifact_id"],
    ["workflow_artifact_name", "workflow_artifact_name"],
  ];
  for (const [evidenceKey, authorityKey] of bindings) if (String(evidence[evidenceKey]) !== required(authority, authorityKey)) blocked(`download-evidence-${evidenceKey}`);
  if (evidence.api_digest !== required(authority, "source_object_api_digest")) blocked("download-evidence-api-digest");
  if (evidence.api_updated_at !== required(authority, "source_object_api_updated_at")) blocked("download-evidence-api-updated-at");
  if (!Array.isArray(evidence.downloads) || evidence.downloads.length !== Number(required(authority, "download_count", /^\d+$/)) || evidence.downloads.length < 3) blocked("download-count");
  const archiveHashes = new Set();
  const innerHashes = new Set();
  for (const [offset, item] of evidence.downloads.entries()) {
    if (item.download_index !== offset + 1 || !Number.isFinite(Date.parse(item.downloaded_at))) blocked("download-record-order-or-time");
    if (item.archive_filename !== required(authority, "archive_filename")) blocked("download-archive-name");
    if (String(item.archive_size) !== required(authority, "source_object_size")) blocked("download-archive-size");
    if (item.archive_sha256 !== required(authority, "source_object_raw_sha256")) blocked("download-archive-sha");
    if (item.inner_manifest_path !== required(authority, "inner_manifest_path")) blocked("download-inner-path");
    if (String(item.inner_manifest_size) !== required(authority, "inner_manifest_size")) blocked("download-inner-size");
    if (item.inner_manifest_sha256 !== required(authority, "inner_manifest_raw_sha256")) blocked("download-inner-sha");
    archiveHashes.add(item.archive_sha256);
    innerHashes.add(item.inner_manifest_sha256);
  }
  if (archiveHashes.size !== 1 || innerHashes.size !== 1) blocked("download-hash-instability");
  exact(authority, "archive_hash_stable", "true");
  exact(authority, "inner_manifest_hash_stable", "true");
}

function verifyExternalLock(profileRoot, authority) {
  const lock = properties(safeFile(profileRoot, "release/EXTERNAL_IDENTITY_OBJECT_LOCK.properties"));
  exact(lock, "external_identity_lock_schema_version", "1");
  const count = Number(required(lock, "external_identity_object_count", /^\d+$/));
  if (count !== 9) blocked("external-identity-object-count");
  exact(lock, "unknown_identity_object_count", "0");
  exact(lock, "cross_object_hash_comparison_count", "0");
  exact(lock, "unsealed_identity_object_count", "0");
  const expectedKinds = ["GIT_TAG", "GITHUB_RELEASE_ABSENCE", "GITHUB_RELEASE_ASSET_ABSENCE", "GITHUB_ACTIONS_ARTIFACT_ZIP", "OCI_MANIFEST", "REGISTRY_DIGEST", "PACKAGE_PROVENANCE", "FIXTURE_AUTHORITY", "RUNTIME_DEPENDENCY_LOCK"];
  for (let index = 1; index <= count; index += 1) {
    const key = `object.${String(index).padStart(3, "0")}`;
    exact(lock, `${key}.kind`, expectedKinds[index - 1]);
    const identities = [
      APPROVED.tag + "@" + APPROVED.commit,
      "NOT_APPLICABLE;required:false;tag:" + APPROVED.tag,
      "NOT_APPLICABLE;release:absent;asset_count:0",
      "run_id:" + APPROVED.run + ";artifact_id:" + required(authority, "workflow_artifact_id") + ";raw_sha256:" + required(authority, "source_object_raw_sha256"),
      "linux/amd64@" + APPROVED.digest,
      "ghcr.io/yinuocheng123-cloud/marketclaw@" + APPROVED.digest,
      "PACKAGE_PROVENANCE.properties",
      "fixtures/FIXTURE_ASSET_AUTHORITY.properties@sha256:" + sha256(Buffer.from(fs.readFileSync(safeFile(profileRoot, "fixtures/FIXTURE_ASSET_AUTHORITY.properties"), "utf8").replace(/\r\n/g, "\n"))),
      "RUNTIME_DEPENDENCY_LOCK.properties",
    ];
    exact(lock, `${key}.identity`, identities[index - 1]);
    required(lock, `${key}.verification`);
    exact(lock, `${key}.sealed`, "true");
  }
}

function verifyManifest(manifestBuffer, authority) {
  if (manifestBuffer.length !== Number(required(authority, "inner_manifest_size", /^\d+$/))) blocked("inner-manifest-size");
  if (sha256(manifestBuffer) !== required(authority, "inner_manifest_raw_sha256", /^[a-f0-9]{64}$/)) blocked("inner-manifest-raw-sha");
  if (manifestBuffer.includes(Buffer.from("\r", "utf8"))) blocked("inner-manifest-line-ending");
  if (manifestBuffer.length === 0 || manifestBuffer[manifestBuffer.length - 1] !== 0x0a) blocked("inner-manifest-trailing-newline");
  const canonical = canonicalizer.canonicalBuffer(manifestBuffer);
  if (sha256(canonical) !== required(authority, "canonical_manifest_sha256", /^[a-f0-9]{64}$/)) blocked("canonical-manifest-sha");
  const manifest = canonicalizer.strictJson(manifestBuffer);
  const applicationCommit = required(authority, "application_commit", /^[a-f0-9]{40}$/);
  const imageDigest = required(authority, "application_image_digest", /^sha256:[a-f0-9]{64}$/);
  const expected = {
    repository: required(authority, "repository"),
    releaseTag: required(authority, "release_tag"),
    tagObjectSHA: required(authority, "tag_object_sha"),
    imageTag: `ghcr.io/yinuocheng123-cloud/marketclaw:${APPROVED.tag}`,
    commitSHA: applicationCommit,
    imageDigest,
    immutableImage: `ghcr.io/yinuocheng123-cloud/marketclaw@${imageDigest}`,
    runID: required(authority, "workflow_run_id"),
    registryPush: true,
    deployment: false,
  };
  for (const [key, value] of Object.entries(expected)) if (manifest[key] !== value) blocked(`manifest-payload-${key}`);
  if (!/^\d+$/.test(manifest.runAttempt) || !Number.isFinite(Date.parse(manifest.generatedAt))) blocked("manifest-dynamic-field-format");
  if (required(authority, "oci_revision") !== applicationCommit) blocked("oci-revision");
  exact(authority, "image_platform", "linux/amd64");
  exact(authority, "manifest_encoding", "UTF-8");
  exact(authority, "manifest_bom_allowed", "false");
  exact(authority, "manifest_line_ending", "LF");
  exact(authority, "manifest_trailing_newline", "true");
  exact(authority, "manifest_schema_version", "marketclaw-release-build-json-v1");
}

function decodeBase64(file) {
  const text = fs.readFileSync(file, "utf8").trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text) || text.length % 4 !== 0) blocked("invalid-archive-base64");
  const buffer = Buffer.from(text, "base64");
  if (buffer.toString("base64") !== text) blocked("noncanonical-archive-base64");
  return buffer;
}

function extractSingleZip(buffer, expectedPath) {
  let eocd = -1;
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0 || eocd + 22 > buffer.length) blocked("source-object-zip-eocd");
  const entryCount = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (entryCount !== 1 || centralOffset + centralSize > eocd) blocked("source-object-member-set");
  if (buffer.readUInt32LE(centralOffset) !== 0x02014b50) blocked("source-object-central-directory");
  const flags = buffer.readUInt16LE(centralOffset + 8);
  const method = buffer.readUInt16LE(centralOffset + 10);
  const compressedSize = buffer.readUInt32LE(centralOffset + 20);
  const uncompressedSize = buffer.readUInt32LE(centralOffset + 24);
  const nameLength = buffer.readUInt16LE(centralOffset + 28);
  const extraLength = buffer.readUInt16LE(centralOffset + 30);
  const commentLength = buffer.readUInt16LE(centralOffset + 32);
  const localOffset = buffer.readUInt32LE(centralOffset + 42);
  if (centralOffset + 46 + nameLength + extraLength + commentLength !== centralOffset + centralSize) blocked("source-object-central-size");
  const member = buffer.subarray(centralOffset + 46, centralOffset + 46 + nameLength).toString("utf8");
  if (member !== expectedPath || member.includes("\\") || member.split("/").includes("..")) blocked("source-object-member-set");
  if ((flags & 1) !== 0 || ![0, 8].includes(method) || buffer.readUInt32LE(localOffset) !== 0x04034b50) blocked("source-object-zip-method-or-encryption");
  const localNameLength = buffer.readUInt16LE(localOffset + 26);
  const localExtraLength = buffer.readUInt16LE(localOffset + 28);
  const localName = buffer.subarray(localOffset + 30, localOffset + 30 + localNameLength).toString("utf8");
  if (localName !== member) blocked("source-object-local-name");
  const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
  if (dataOffset + compressedSize > centralOffset) blocked("source-object-compressed-size");
  const compressed = buffer.subarray(dataOffset, dataOffset + compressedSize);
  let output;
  try {
    output = method === 8 ? zlib.inflateRawSync(compressed) : Buffer.from(compressed);
  } catch {
    blocked("source-object-deflate");
  }
  if (output.length !== uncompressedSize) blocked("source-object-uncompressed-size");
  return output;
}

function verifyArchive(archiveBuffer, authority, expectedManifest) {
  if (archiveBuffer.length !== Number(required(authority, "source_object_size", /^\d+$/))) blocked("source-object-size");
  const archiveSha = sha256(archiveBuffer);
  if (archiveSha !== required(authority, "source_object_raw_sha256", /^[a-f0-9]{64}$/)) blocked("source-object-raw-sha");
  exact(authority, "source_object_api_digest", `sha256:${archiveSha}`);
  const inner = extractSingleZip(archiveBuffer, required(authority, "inner_manifest_path"));
  if (!inner.equals(expectedManifest)) blocked("archive-inner-vs-embedded-manifest");
  verifyManifest(inner, authority);
}

function verify(options) {
  if (process.env.MARKETCLAW_RELEASE_AUTHORITY_INJECT_FAILURE === "child-nonzero") blocked("injected-child-nonzero");
  const profileRoot = fs.realpathSync(path.resolve(options.get("--profile-root")));
  const authorityFile = options.has("--authority") ? path.resolve(options.get("--authority")) : path.join(profileRoot, "release", "RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties");
  const authority = properties(authorityFile);
  exact(authority, "authority_schema_version", "3");
  exact(authority, "repository", APPROVED.repository);
  exact(authority, "release_tag", APPROVED.tag);
  exact(authority, "application_commit", APPROVED.commit);
  exact(authority, "application_image_digest", APPROVED.digest);
  exact(authority, "tag_type", "annotated");
  exact(authority, "tag_object_sha", APPROVED.tagObject);
  exact(authority, "workflow_run_id", APPROVED.run);
  exact(authority, "github_release_required", "false");
  exact(authority, "authority_verdict", "PASS");
  exact(authority, "authority_created_from_verified_source", "true");
  exact(authority, "authority_self_hash_mode", "NONE");
  for (const forbidden of ["manifest_sha256", "release_manifest_sha256", "authority_sha256", "authority_placeholder_sha256"]) if (authority.has(forbidden)) blocked(`ambiguous-or-self-hash-field:${forbidden}`);
  exact(authority, "source_object_kind", "GITHUB_ACTIONS_ARTIFACT_ZIP");
  exact(authority, "release_asset_id", "NOT_APPLICABLE");
  exact(authority, "release_asset_name", "NOT_APPLICABLE");
  exact(authority, "release_asset_count", "0");
  exact(authority, "release_id", "NOT_APPLICABLE");
  required(authority, "workflow_artifact_id", /^\d+$/);
  const canonicalizerFile = safeFile(profileRoot, required(authority, "canonicalizer_path"));
  exact(authority, "canonicalizer_version", canonicalizer.VERSION);
  exact(authority, "canonicalizer_sha256", sha256(fs.readFileSync(canonicalizerFile)));
  const embeddedManifest = fs.readFileSync(safeFile(profileRoot, required(authority, "embedded_manifest_path")));
  verifyManifest(embeddedManifest, authority);
  verifyEvidence(profileRoot, authority);
  verifyExternalLock(profileRoot, authority);
  const archiveBuffer = options.has("--archive") ? fs.readFileSync(path.resolve(options.get("--archive"))) : decodeBase64(safeFile(profileRoot, required(authority, "embedded_source_archive_base64_path")));
  verifyArchive(archiveBuffer, authority, embeddedManifest);
  return { authority, archiveSha256: sha256(archiveBuffer), canonicalSha256: sha256(canonicalizer.canonicalBuffer(embeddedManifest)) };
}

function main() {
  try {
    const result = verify(parseArgs(process.argv.slice(2)));
    console.log(`releaseManifestAuthority=PASS authority_state=RELEASE_MANIFEST_VERIFIED sourceObjectKind=${result.authority.get("source_object_kind")} workflowRunId=${result.authority.get("workflow_run_id")} workflowArtifactId=${result.authority.get("workflow_artifact_id")} sourceObjectRawSha256=${result.archiveSha256} innerManifestRawSha256=${result.authority.get("inner_manifest_raw_sha256")} canonicalManifestSha256=${result.canonicalSha256} applicationCommit=${result.authority.get("application_commit")} applicationImageDigest=${result.authority.get("application_image_digest")} ociRevision=${result.authority.get("oci_revision")} productionAccessed=false`);
  } catch (error) {
    console.error(`releaseManifestAuthority=FAIL authority_state=BLOCKED reason=${error.message} productionAccessed=false`);
    process.exit(2);
  }
}

if (require.main === module) main();

module.exports = { APPROVED, verifyApplicationIdentity, verifyRuntimeIdentity, parseArgs, properties, sha256, verify, verifyArchive, verifyEvidence, verifyExternalLock, verifyManifest };
