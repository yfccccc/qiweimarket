const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const baseline = "ac705212692307c24d9e378f59e4b91c176c5e67";
const phase1Head = "c9328264ce76f755ee4062f82e22b3d91886ed89";
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const battleConsole = read("components/battle-console.tsx");
const styles = read("app/globals.css");

const changed = execFileSync("git", ["diff", "--name-only", baseline, phase1Head, "--"], { cwd: root, encoding: "utf8" })
  .trim().split(/\r?\n/).filter(Boolean);
const forbidden = changed.filter(file => /^(app\/api|lib|prisma|middleware\.ts|next\.config)/.test(file));

assert.deepEqual(forbidden, [], `UI phase changed protected application files: ${forbidden.join(", ")}`);
assert.match(battleConsole, /className="workbench-module-nav customer-context-nav"/);
assert.match(battleConsole, /className="workbench-customer-bar"/);
assert.match(battleConsole, />客户原话</);
assert.match(battleConsole, />最新销售判断</);
assert.match(battleConsole, />建议回复</);
assert.match(battleConsole, />下一步</);
assert.match(battleConsole, /系统不会自动向客户发送消息/);
assert.match(battleConsole, /添加第一个客户/);
assert.match(battleConsole, /等待企微客户进入/);
assert.match(styles, /grid-template-columns:\s*212px minmax\(0, 1fr\)/);
assert.match(styles, /@media \(max-width: 900px\)/);
assert.match(styles, /@media \(max-width: 560px\)/);
assert.match(styles, /:focus-visible/);
assert.match(styles, /prefers-reduced-motion/);
assert.doesNotMatch(styles, /Human UI phase 1[\s\S]*linear-gradient/);

console.log(JSON.stringify({
  status: "PASS",
  baseline,
  changedFiles: changed,
  protectedApplicationFilesChanged: false,
  applicationLogicChanged: false,
  apiChanged: false,
  databaseChanged: false,
  permissionChanged: false,
  tenantLogicChanged: false,
  aiGenerationChanged: false,
  wecomFlowChanged: false
}));
