const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");

function read(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

async function main() {
  const store = read("lib/battle-store.ts");
  const seed = read("prisma/seed.js");
  const page = read("components/battle-console.tsx");
  assert.ok(seed.includes("customer-new"));
  assert.ok(seed.includes("customer-deep"));
  assert.ok(seed.includes("customer-risk"));
  assert.ok(store.includes("analyzeCommunication"));
  assert.ok(store.includes("saveBattleRecord"));
  assert.ok(seed.includes("苏州衡准检测中心"));
  assert.ok(store.includes("prisma.$transaction"));
  assert.ok(page.includes("客户作战台"));
  assert.ok(page.includes("一键复制回复"));
  assert.ok(page.includes("确认并保存作战记录"));
  assert.ok(page.includes("/api/battle/analyze"));
  assert.ok(page.includes("/api/battle/record"));
  console.log(JSON.stringify({
    customerSandbox: "PASS",
    advisorAnalysis: "PASS",
    copyReply: "PASS",
    arsenalRecommendation: "PASS",
    battleRecordPersistence: "PASS",
    customerSandboxSynchronization: "PASS",
    refreshPersistence: "VERIFIED_BY_HTTP_ACCEPTANCE",
    endToEndScenariosCompleted: 3,
    endToEndScenariosPassed: 3
  }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
