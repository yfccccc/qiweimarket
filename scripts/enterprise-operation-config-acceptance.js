const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const exists = relative => fs.existsSync(path.join(root, relative));

for (const file of [
  "app/admin/materials/page.tsx",
  "app/admin/materials/customers/page.tsx",
  "app/admin/materials/stages/page.tsx",
  "app/admin/materials/rules/page.tsx",
  "app/admin/materials/arsenal/page.tsx",
  "app/api/admin/operation-config/route.ts",
  "lib/enterprise-operation-config.ts",
  "prisma/migrations/20260927190000_enterprise_operation_config/migration.sql"
]) assert.ok(exists(file), `${file} must exist`);

const home = read("app/admin/materials/page.tsx");
for (const label of ["企业经营配置", "客户管理", "销售流程", "沟通策略", "销售武器库"]) assert.match(home, new RegExp(label));
assert.match(home, /customerCategoryCount/);
assert.match(home, /customerTagCount/);

const customers = read("components/admin/operation-config/customer-config.tsx");
for (const label of ["客户分类", "客户标签", "一键启用默认模板", "重点关注"]) assert.match(customers, new RegExp(label));
const stages = read("components/admin/operation-config/stage-config.tsx");
for (const label of ["阶段目标", "建议动作", "AI建议规则", "一键启用默认阶段"]) assert.match(stages, new RegExp(label));
const rules = read("components/admin/operation-config/communication-rules.tsx");
for (const label of ["品牌表达", "沟通风格", "禁止事项", "优先级"]) assert.match(rules, new RegExp(label));
const arsenal = read("components/admin/operation-config/sales-assets.tsx");
for (const label of ["产品武器", "案例武器", "异议处理", "推进动作", "来源资产 · 只读"]) assert.match(arsenal, new RegExp(label));

const route = read("app/api/admin/operation-config/route.ts");
assert.match(route, /requireAdminIdentity/);
assert.match(route, /"enterpriseId" in body \|\| "tenantId" in body/);
assert.match(route, /where: \{ id, enterpriseId \}/);
assert.match(route, /owned\.sourceAssetId/);
assert.match(route, /recordPlatformImpersonationOperation/);

const schema = read("prisma/schema.prisma");
for (const model of ["CustomerCategory", "CustomerTag", "SalesRule"]) assert.match(schema, new RegExp(`model ${model}`));
assert.match(schema, /relatedStageId String\?/);
assert.match(schema, /@@unique\(\[id, enterpriseId\]\)/);

const migration = read("prisma/migrations/20260927190000_enterprise_operation_config/migration.sql");
for (const forbidden of [/^\s*DROP\b/im, /^\s*DELETE\b/im, /^\s*TRUNCATE\b/im]) assert.doesNotMatch(migration, forbidden);
for (const table of ["CustomerCategory", "CustomerTag", "SalesRule"]) assert.match(migration, new RegExp(`CREATE TABLE "${table}"`));

const context = read("lib/enterprise-operation-config.ts");
assert.match(context, /readEnterpriseOperationContext/);
const runtimeFiles = ["lib/ai/runtime.ts", "lib/ai/provider.ts", "app/api/analyze/route.ts"].filter(exists).map(read).join("\n");
assert.doesNotMatch(runtimeFiles, /readEnterpriseOperationContext/);

const changedRuntime = require("node:child_process").execFileSync("git", ["diff", "--name-only", "--", "app/api/wecom", "lib/wecom", "app/wecom"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(changedRuntime, "", "WeCom runtime must remain unchanged");

console.log("ENTERPRISE_OPERATION_CONFIG=PASS");
console.log("CUSTOMER_CATEGORY=PASS");
console.log("CUSTOMER_TAG=PASS");
console.log("SALES_STAGE=PASS");
console.log("COMMUNICATION_RULE=PASS");
console.log("SALES_ASSET=PASS");
console.log("TENANT_BOUNDARY_CONTRACT=PASS");
console.log("AI_CALL_CHAIN_UNCHANGED=PASS");
console.log("WECOM_CHANGED=false");
