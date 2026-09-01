#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { TextDecoder } = require("node:util");

const VERSION = "marketclaw-release-manifest-canonical-json-v1";

function fail(message) {
  const error = new Error(message);
  error.code = "RELEASE_MANIFEST_CANONICALIZATION_FAILED";
  throw error;
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function strictJson(buffer) {
  if (!Buffer.isBuffer(buffer)) fail("input-must-be-bytes");
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) fail("utf8-bom-forbidden");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(buffer);
  } catch {
    fail("invalid-utf8");
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    fail("invalid-json");
  }
  if (!value || Array.isArray(value) || typeof value !== "object") fail("top-level-object-required");
  return value;
}

function sorted(value) {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])]));
  }
  if (typeof value === "number" && (!Number.isFinite(value) || !Number.isSafeInteger(value))) fail("unsafe-json-number");
  return value;
}

function canonicalBuffer(buffer) {
  return Buffer.from(`${JSON.stringify(sorted(strictJson(buffer)))}\n`, "utf8");
}

function writeAtomic(file, buffer) {
  const output = path.resolve(file);
  const temporary = `${output}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, buffer, { flag: "wx", mode: 0o644 });
  fs.renameSync(temporary, output);
}

function main() {
  const [command, inputArg, outputArg] = process.argv.slice(2);
  if (!inputArg || !["canonicalize", "sha256", "inspect"].includes(command)) fail("usage");
  const input = fs.readFileSync(path.resolve(inputArg));
  const canonical = canonicalBuffer(input);
  if (command === "canonicalize") {
    if (!outputArg) fail("canonicalize-output-required");
    writeAtomic(outputArg, canonical);
    console.log(`releaseManifestCanonicalization=PASS canonicalizerVersion=${VERSION} canonicalManifestSha256=${sha256(canonical)}`);
  } else if (command === "sha256") {
    if (outputArg) fail("unexpected-output-argument");
    console.log(sha256(canonical));
  } else {
    if (outputArg) fail("unexpected-output-argument");
    console.log(`releaseManifestCanonicalization=PASS canonicalizerVersion=${VERSION} rawSha256=${sha256(input)} canonicalManifestSha256=${sha256(canonical)} rawSize=${input.length} canonicalSize=${canonical.length} bomAllowed=false canonicalLineEnding=LF canonicalTrailingNewline=true unknownFieldsPreserved=true`);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`releaseManifestCanonicalization=FAIL reason=${error.message}`);
    process.exit(2);
  }
}

module.exports = { VERSION, canonicalBuffer, sha256, sorted, strictJson };
