"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = process.argv[2] && path.resolve(process.argv[2]);
if (!root || !fs.statSync(root).isDirectory()) {
  console.error("usage: normalize-final-package.js <package-root>");
  process.exit(2);
}

let normalized = 0;
const executableNodeTools = new Set([
  "deployment/shared-host/tools/nginx-upstream-transform.js",
  "deployment/shared-host/tools/offline-image-manifest.js",
  "deployment/shared-host/tools/observation-decision.js",
  "deployment/shared-host/tools/pm2-expected-services.js",
]);
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      fs.chmodSync(target, 0o755);
      walk(target);
      continue;
    }
    if (!entry.isFile()) continue;
    const buffer = fs.readFileSync(target);
    if (!buffer.includes(0)) {
      const source = buffer.toString("utf8");
      const lf = source.replace(/\r\n/g, "\n");
      if (lf.includes("\r")) throw new Error(`standalone CR rejected: ${path.relative(root, target)}`);
      if (lf !== source) {
        fs.writeFileSync(target, lf);
        normalized += 1;
      }
    }
    const relative = path.relative(root, target).split(path.sep).join("/");
    fs.chmodSync(target, /^deployment\/shared-host\/scripts\/[^/]+\.sh$/.test(relative) || executableNodeTools.has(relative) ? 0o755 : 0o644);
  }
}

fs.chmodSync(root, 0o755);
walk(root);
console.log(`packageNormalization=PASS crlfFilesNormalized=${normalized} shellMode=0755 executableNodeTools=0755 regularMode=0644 directoryMode=0755 nestedExecuteBitRequired=false`);
