const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(process.env.MARKETCLAW_SCOPE_ROOT || path.join(__dirname, ".."));
const forbidden = [
  "baota",
  "宝塔",
  "kubernetes",
  "redis",
  "messagequeue",
  "message queue",
  "消息队列",
  "微服务",
  "nginx",
  "remote helper",
  "command bundle",
  "plan/apply"
];
const declarationFiles = new Set([
  "AGENTS.md",
  "README.md",
  "docs/MARKETCLAW-CLEAN-REBUILD-CHARTER.md",
  "docs/testing/ROUND6_BUSINESS_REASONING_DEPTH_FAILURE_MAP.json",
  "scripts/scope-guard.js",
  "scripts/scope-guard-regression.js"
]);

function indexedFiles() {
  const output = execFileSync("git", ["ls-files", "--cached", "-z"], { cwd: root, encoding: "utf8" });
  return output.split("\0").filter(Boolean);
}

function scanText(relative, text, source) {
  let conflict = false;
  const normalized = text.toLowerCase();
  if (!declarationFiles.has(relative)) {
    for (const word of forbidden) {
      if (normalized.includes(word.toLowerCase())) {
        console.error(`SCOPE_CONFLICT ${relative} (${source}) contains ${word}`);
        conflict = true;
      }
    }
  }
  return conflict;
}

let failed = false;
for (const relative of indexedFiles()) {
  if (!/\.(ts|tsx|js|json|md|yml|yaml|example|mjs|css|conf|sh)$/.test(relative)) continue;
  const file = path.join(root, relative);
  const indexedText = execFileSync("git", ["show", `:${relative}`], { cwd: root, encoding: "utf8" });
  failed = scanText(relative, indexedText, "index") || failed;
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
  const workingText = fs.readFileSync(file, "utf8");
  if (workingText !== indexedText) failed = scanText(relative, workingText, "working-tree") || failed;
}

if (failed) process.exit(1);
console.log("scopeGuard=PASS indexedOnly=true deploymentStandard=CADDY");
