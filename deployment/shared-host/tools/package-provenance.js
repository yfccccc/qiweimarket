"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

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
    "provenance_schema_version=1",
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
  ].join("\n")}\n`;
}

const [command, ...args] = process.argv.slice(2);
if (command === "create") {
  const [identityArg, outputArg, wrapperCommit, wrapperRef, sourceDateEpoch, fileCount] = args;
  if (!identityArg || !outputArg || !wrapperCommit || !wrapperRef || !sourceDateEpoch || !fileCount) {
    fail("usage: package-provenance.js create <identity> <output> <wrapper-commit> <wrapper-ref> <source-date-epoch> <file-count>");
  }
  if (!/^[a-f0-9]{40}$/.test(wrapperCommit)) fail("wrapper commit must be 40 lowercase hex characters");
  if (!/^\d+$/.test(sourceDateEpoch) || !/^\d+$/.test(fileCount)) fail("invalid numeric provenance field");
  const identity = parseProperties(path.resolve(identityArg));
  if (requireIdentity(identity, "identity_verdict") !== "PASS") fail("identity authority is not PASS");
  const commits = ["tag_commit", "release_commit", "release_manifest_commit", "oci_revision"].map(key => requireIdentity(identity, key, /^[a-f0-9]{40}$/));
  if (new Set(commits).size !== 1) fail("identity authority commit mismatch");
  const digest = requireIdentity(identity, "image_digest", /^sha256:[a-f0-9]{64}$/);
  if (digest !== requireIdentity(identity, "registry_digest", /^sha256:[a-f0-9]{64}$/)) fail("identity authority digest mismatch");
  const output = path.resolve(outputArg);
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
    manifestSha: "0".repeat(64),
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
