const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

const schema = read("prisma/schema.prisma");
const migration = read("prisma/migrations/20260927230000_enterprise_lifecycle_management/migration.sql");
const route = read("app/api/platform/enterprises/route.ts");
const page = read("app/platform/page.tsx");
const table = read("components/platform/enterprise-lifecycle-table.tsx");
const provisioning = read("lib/platform/enterprise-provisioning.ts");
const lifecycle = read("lib/platform/enterprise-lifecycle.ts");
const auth = read("lib/auth-mode.ts");
const login = read("app/api/auth/login/route.ts");
const impersonation = read("lib/platform/impersonation.ts");

for (const field of ["enterprise_type", "enterprise_status", "activated_at", "service_duration_days", "expire_at", "source_type", "deletion_requested_at"]) {
  assert.match(schema, new RegExp(`@map\\(\"${field}\"\\)`), `missing mapped lifecycle field ${field}`);
  assert.match(migration, new RegExp(`\"${field}\"`), `migration missing lifecycle field ${field}`);
}
assert.match(migration, /CHECK \("enterprise_type" IN \('formal', 'trial', 'test', 'internal'\)\)/);
assert.match(migration, /CHECK \("enterprise_status" IN \('active', 'disabled', 'archived'\)\)/);
assert.match(provisioning, /calculateEnterpriseExpireAt\(activatedAt, serviceDurationDays\)/);
assert.match(lifecycle, /calculateEnterpriseExpireAt\(enterprise\.activatedAt, input\.serviceDurationDays\)/);
assert.doesNotMatch(migration, /\bDROP\b|TRUNCATE|DELETE FROM/i);

assert.match(route, /requirePlatformAdminIdentity\(\)/);
assert.match(route, /export async function PATCH/);
assert.match(route, /updateEnterpriseLifecycle/);
assert.match(provisioning, /enterpriseType: input\.enterpriseType \?\? DEFAULT_ENTERPRISE_TYPE/);
assert.match(provisioning, /enterpriseStatus: "active"/);
assert.match(provisioning, /calculateEnterpriseExpireAt\(activatedAt, serviceDurationDays\)/);
assert.match(provisioning, /WHOLE_WOOD_BUSINESS_PACK_V1\.name/);

for (const copy of ["正常企业", "试用企业", "停用企业", "归档企业", "BusinessPack", "开通日期", "到期日期", "剩余天数", "最后活跃", "删除待确认"]) {
  assert.match(table + page, new RegExp(copy), `missing lifecycle UI copy: ${copy}`);
}
assert.match(table, /deleteConfirmation !== enterprise\.name/);
assert.match(table, /本版本不会删除数据库、知识库、配置或历史记录/);
assert.doesNotMatch(route + lifecycle, /\.delete\(|deleteMany\(|\bDELETE\b/);

assert.match(login, /user\.enterprise\.enterpriseStatus === "active"/);
assert.match(auth, /enterpriseIsUsable\(user\.enterprise\.enterpriseStatus\)/);
assert.match(auth, /enterpriseIsUsable\(impersonation\.enterprise\.enterpriseStatus\)/);
assert.match(impersonation, /ENTERPRISE_UNAVAILABLE/);
assert.match(lifecycle, /platformImpersonationSession\.updateMany/);
assert.doesNotMatch(schema, /enum\s+Role|model\s+Permission|model\s+Subscription|model\s+Invoice/);

console.log(JSON.stringify({
  status: "ENTERPRISE_LIFECYCLE_STATIC_PASS",
  additiveFields: 7,
  physicalDelete: false,
  loginArchitectureChanged: false,
  inactiveEnterpriseDenied: true,
  platformAdminOnly: true,
  businessPackReadOnlyDisplay: true
}));
