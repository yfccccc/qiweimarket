"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const [rootArg, outputArg] = process.argv.slice(2);
if (!rootArg || !outputArg) {
  console.error("usage: final-package-manifest.js <extracted-package-root> <output-properties>");
  process.exit(2);
}

const root = path.resolve(rootArg);
const output = path.resolve(outputArg);
const expectedOwner = process.env.MARKETCLAW_PACKAGE_EXPECTED_OWNER || "root:root";
const callers = {
  "deployment/shared-host/scripts/common.sh": "all shared-host shell scripts (dot/source)",
  "deployment/shared-host/scripts/health-check.sh": "deploy.sh;verify.sh;operator",
  "deployment/shared-host/scripts/nginx-atomic.sh": "execute-cutover.sh;rollback.sh;operator",
  "deployment/shared-host/scripts/rollback.sh": "execute-rollback.sh;observe.sh;operator",
  "deployment/shared-host/scripts/curl-basic-wrapper.sh": "minute-zero-api-from-stdin.sh;api-gate-observable.sh",
  "deployment/shared-host/scripts/api-gate-observable.sh": "minute-zero-api-from-stdin.sh;operator",
  "deployment/shared-host/scripts/minute-zero-api-from-stdin.sh": "operator (outer entry)",
  "deployment/shared-host/scripts/candidate-transport-preflight.sh": "candidate-transport-orchestrator.sh;operator",
  "deployment/shared-host/scripts/candidate-transport-orchestrator.sh": "operator (outer entry)",
  "deployment/shared-host/tools/render-candidate-transport-nginx.js": "operator before candidate-transport-orchestrator.sh",
  "deployment/shared-host/scripts/fixture-stage-observable.sh": "operator (synthetic fixture stage or cleanup entry)",
  "deployment/shared-host/scripts/fixture-stage-command.sh": "fixture-stage-observable.sh only",
  "deployment/shared-host/scripts/execute-cutover.sh": "operator (outer entry)",
  "deployment/shared-host/scripts/execute-rollback.sh": "operator (outer entry)",
};
const executableNodeTools = new Set([
  "deployment/shared-host/tools/nginx-upstream-transform.js",
  "deployment/shared-host/tools/offline-image-manifest.js",
  "deployment/shared-host/tools/observation-decision.js",
  "deployment/shared-host/tools/pm2-expected-services.js",
]);

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target) : entry.isFile() ? [target] : [];
  });
}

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

function interpreter(buffer, relative) {
  const first = buffer.toString("utf8", 0, Math.min(buffer.length, 256)).split(/\r?\n/, 1)[0];
  if (first.startsWith("#!")) return first.slice(2).trim();
  if (relative.endsWith(".js")) return "node";
  return "NONE";
}

const files = walk(root).sort((a, b) => a.localeCompare(b));
const lines = [
  "manifest_version=1",
  `file_count=${files.length}`,
  `expected_owner=${expectedOwner}`,
];
files.forEach((file, index) => {
  const key = `file.${String(index + 1).padStart(3, "0")}`;
  const relative = path.relative(root, file).split(path.sep).join("/");
  const buffer = fs.readFileSync(file);
  const mode = (/^deployment\/shared-host\/scripts\/[^/]+\.sh$/.test(relative) || executableNodeTools.has(relative) ? 0o755 : 0o644).toString(8).padStart(4, "0");
  lines.push(`${key}.path=${relative}`);
  lines.push(`${key}.sha256=${crypto.createHash("sha256").update(buffer).digest("hex")}`);
  lines.push(`${key}.size=${buffer.length}`);
  lines.push(`${key}.newline=${newlineMode(buffer)}`);
  lines.push(`${key}.mode=${mode}`);
  lines.push(`${key}.expected_owner=${expectedOwner}`);
  lines.push(`${key}.interpreter=${interpreter(buffer, relative)}`);
  lines.push(`${key}.callers=${callers[relative] || (relative.includes("/tools/") ? "declared shell or test caller" : "package/runtime data")}`);
});
fs.writeFileSync(output, `${lines.join("\n")}\n`, { mode: 0o600 });
