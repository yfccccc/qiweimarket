"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const [rootArg, manifestArg] = process.argv.slice(2);
if (!rootArg || !manifestArg) {
  console.error("usage: verify-final-package-manifest.js <extracted-package-root> <manifest-properties>");
  process.exit(2);
}
const root = path.resolve(rootArg);
const properties = new Map(fs.readFileSync(manifestArg, "utf8").trim().split("\n").map(line => {
  const index = line.indexOf("=");
  return [line.slice(0, index), line.slice(index + 1)];
}));
const count = Number(properties.get("file_count"));
if (!Number.isInteger(count) || count < 1) throw new Error("invalid file_count");

function newlineMode(buffer) {
  if (buffer.includes(0)) return "BINARY";
  const text = buffer.toString("utf8");
  const crlf = (text.match(/\r\n/g) || []).length;
  const lf = (text.match(/(?<!\r)\n/g) || []).length;
  if (crlf && lf) return "MIXED";
  if (crlf) return "CRLF";
  if (lf) return "LF";
  return "NONE";
}

for (let index = 1; index <= count; index += 1) {
  const key = `file.${String(index).padStart(3, "0")}`;
  const relative = properties.get(`${key}.path`);
  const file = path.resolve(root, relative);
  if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) throw new Error(`invalid path: ${relative}`);
  const buffer = fs.readFileSync(file);
  const stat = fs.statSync(file);
  const actual = {
    sha256: crypto.createHash("sha256").update(buffer).digest("hex"),
    size: String(buffer.length),
    newline: newlineMode(buffer),
    mode: (stat.mode & 0o777).toString(8).padStart(4, "0"),
  };
  for (const [field, value] of Object.entries(actual)) {
    if (properties.get(`${key}.${field}`) !== value) throw new Error(`manifest mismatch path=${relative} field=${field}`);
  }
  if (properties.get(`${key}.expected_owner`) === "root:root" && (stat.uid !== 0 || stat.gid !== 0)) throw new Error(`owner mismatch path=${relative}`);
}
console.log(`finalPackageManifestVerification=PASS files=${count} hashes=true sizes=true newlines=true modes=true owners=true`);
