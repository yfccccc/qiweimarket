const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

const consoleSource = read("components/battle-console.tsx");
const store = read("lib/battle-store.ts");
const rootPage = read("app/page.tsx");
const routes = ["advisor", "arsenal", "customer-sandbox", "action-log", "cnas-sales", "cnas"];

for (const text of ["当前客户", "客户问题输入与上下文判断", "参谋分析", "简短", "标准", "详细", "人工编辑", "企业微信草稿承接", "一键复制", "资料推荐", "跟进建议", "作战记录", "历史沟通", "风险判断", "人工发送边界"]) assert.ok(consoleSource.includes(text), `missing ${text}`);
for (const route of routes) {
  const source = read(`app/wecom-sidebar/${route}/page.tsx`);
  assert.ok(source.includes("BattleConsole"), `${route} must render shared product core`);
  assert.match(source, /return\s+<BattleConsole\b/, `${route} must render the shared product core rather than only redirect`);
  if (source.includes("redirect(")) {
    assert.ok(source.includes("resolveBattleContext(") && source.includes("resolvedCustomerId") && source.includes("resolvedBusinessPackId"), `${route} may redirect only to canonicalize a customer-bound BusinessPack context`);
  }
}
assert.match(store, /resolveBattleContext\(input: \{ enterpriseId: string;/, "battle context must require an explicit tenant");
assert.match(store, /where: \{ enterpriseId, enabled: true \}/, "BusinessPack resolution must remain tenant scoped");
assert.ok(store.includes("businessPackId"));
assert.ok(store.includes("prisma.$transaction"));
assert.ok(store.includes("allowedArsenal"));
assert.ok(rootPage.includes('const requestedCustomerId = query?.customerId?.trim() || "";'), "root route must normalize an absent customerId before canonical redirect comparison");
assert.ok(rootPage.includes("requestedCustomerId !== context.resolvedCustomerId"), "root route must compare normalized customer identity to prevent an empty-tenant redirect loop");
assert.ok(consoleSource.includes('data-testid={hasCustomers ? "customer-selection" : "zero-customer-state"}'), "empty tenants must render an explicit zero-Customer state");
assert.ok(consoleSource.includes("添加第一个客户") && consoleSource.includes("等待企微客户进入"), "zero-Customer state must retain both supported entry actions");
console.log(JSON.stringify({ productLoop:"PASS", legacyDeepLinks:"PASS", sharedProductCore:"PASS", businessPackIsolation:"PASS", persistenceBoundary:"PASS", emptyTenantNoRedirectLoop:"PASS" }, null, 2));
