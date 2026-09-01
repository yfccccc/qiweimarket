"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = process.argv[2] && path.resolve(process.argv[2]);
if (!root || !fs.statSync(root).isDirectory()) {
  console.error("usage: normalize-final-package.js <package-root>");
  process.exit(2);
}
if (process.env.MARKETCLAW_PACKAGE_INJECT_FAILURE === "mode-normalization-failure") {
  console.error("injected mode normalization failure");
  process.exit(76);
}
const sourceDateEpoch = Number(process.env.SOURCE_DATE_EPOCH);
if (!Number.isInteger(sourceDateEpoch) || sourceDateEpoch < 1) {
  console.error("SOURCE_DATE_EPOCH must be a positive integer");
  process.exit(2);
}
const fixedTime = new Date(sourceDateEpoch * 1000);

let normalized = 0;
const executableNodeTools = new Set([
  "deployment/shared-host/fixtures/rc13-production-gate-fixture-runner.js",
  "deployment/shared-host/tools/clean-room-package.js",
  "deployment/shared-host/tools/nginx-upstream-transform.js",
  "deployment/shared-host/tools/offline-image-manifest.js",
  "deployment/shared-host/tools/observation-decision.js",
  "deployment/shared-host/tools/pm2-expected-services.js",
  "deployment/shared-host/tools/render-production-gate-fixture.js",
  "deployment/shared-host/tools/runtime-dependency-lock.js",
  "deployment/shared-host/tools/release-manifest-canonicalizer.js",
  "deployment/shared-host/tools/sealed-change-authority.js",
  "deployment/shared-host/tools/sealed-ssh-stdin.js",
  "deployment/shared-host/tools/verify-readonly-query-authority.js",
  "deployment/shared-host/tools/verify-release-manifest-authority.js",
  "deployment/shared-host/tools/verify-fixture-assets.js",
]);
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      fs.chmodSync(target, 0o755);
      walk(target);
      fs.utimesSync(target, fixedTime, fixedTime);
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
    fs.chmodSync(target, relative.endsWith(".sh") || executableNodeTools.has(relative) ? 0o755 : 0o644);
    fs.utimesSync(target, fixedTime, fixedTime);
  }
}

fs.chmodSync(root, 0o755);
walk(root);
fs.utimesSync(root, fixedTime, fixedTime);
console.log(`packageNormalization=PASS crlfFilesNormalized=${normalized} shellMode=0755 executableNodeTools=0755 regularMode=0644 directoryMode=0755 nestedExecuteBitRequired=false`);
