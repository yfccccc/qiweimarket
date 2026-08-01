const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const forbidden = [
  "baota",
  "宝塔",
  "kubernetes",
  "redis",
  "messagequeue",
  "remote helper",
  "command bundle",
  "plan/apply"
];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
  if (entry.name === ".git" || entry.name === ".next" || entry.name === "node_modules") return [];
    if (entry.isDirectory()) return walk(full);
    return [full];
  });
}

let failed = false;
for (const file of walk(root)) {
  if (!/\.(ts|tsx|js|json|md|yml|yaml|example|mjs|css)$/.test(file)) continue;
  const relative = path.relative(root, file).replace(/\\/g, "/");
  if (
    relative === "scripts/scope-guard.js"
    || relative === "AGENTS.md"
    || relative === "README.md"
    || relative.startsWith("docs/")
  ) continue;
  const text = fs.readFileSync(file, "utf8").toLowerCase();
  for (const word of forbidden) {
    if (text.includes(word.toLowerCase()) && !file.endsWith("MARKETCLAW-CLEAN-REBUILD-CHARTER.md")) {
      console.error(`SCOPE_CONFLICT ${relative} contains ${word}`);
      failed = true;
    }
  }
}

if (failed) process.exit(1);
console.log("scopeGuard=PASS");
