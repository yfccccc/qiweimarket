#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");

function sha256(path) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(path);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function main() {
  const [mode, manifestPath, archivePath, image, commit, tag, imageId, labelsJson] = process.argv.slice(2);
  if (mode === "create") {
    if (!/@sha256:[0-9a-f]{64}$/.test(image)) throw new Error("immutable image is required");
    const labels = JSON.parse(labelsJson);
    if (labels["org.opencontainers.image.revision"] !== commit || labels["org.opencontainers.image.version"] !== tag) throw new Error("OCI identity labels do not match");
    fs.writeFileSync(manifestPath, `${JSON.stringify({ schema: 1, image, commit, tag, imageId, archiveSha256: await sha256(archivePath), labels }, null, 2)}\n`, { mode: 0o600, flag: "wx" });
  } else if (mode === "verify") {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (manifest.schema !== 1 || manifest.image !== image || manifest.commit !== commit || manifest.tag !== tag) throw new Error("offline manifest identity mismatch");
    if (manifest.archiveSha256 !== await sha256(archivePath)) throw new Error("offline archive checksum mismatch");
    if (manifest.labels?.["org.opencontainers.image.revision"] !== commit || manifest.labels?.["org.opencontainers.image.version"] !== tag) throw new Error("offline OCI label mismatch");
    process.stdout.write("offlineImageManifest=PASS\n");
  } else throw new Error("mode must be create or verify");
}

main().catch((error) => { console.error(String(error.message || error)); process.exit(1); });
