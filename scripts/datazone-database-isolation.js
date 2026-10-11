const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

if (!process.env.DATABASE_URL || !/127\.0\.0\.1:(55445|[0-9]{5})\//.test(process.env.DATABASE_URL)) {
  throw new Error("DATAZONE_DATABASE_TEST_REQUIRES_LOOPBACK_DATABASE");
}

const prisma = new PrismaClient();
const sentinel = new Error("ROLLBACK_SYNTHETIC_FIXTURE");

async function isolationTest() {
  try {
    await prisma.$transaction(async tx => {
      for (const tenant of ["dz-tenant-a", "dz-tenant-b"]) {
        await tx.enterprise.create({ data: { id: tenant, name: tenant } });
        await tx.businessPack.create({ data: { id: `${tenant}-pack`, enterpriseId: tenant, name: "Synthetic Pack" } });
        await tx.customer.create({ data: { id: `${tenant}-customer`, enterpriseId: tenant, businessPackId: `${tenant}-pack`,
          name: "Synthetic Customer", contact: "Synthetic", stage: "new", coreNeed: "test", obstacle: "test", stakeholderRead: "test",
          lastCommunication: "", risk: "test", opportunity: "test", nextAction: "test" } });
      }
      const shared = { customerId: "dz-tenant-a-customer", messageId: "same-provider-message", status: "ready", analysisJson: "{}" };
      await tx.wecomSmartReplyResult.create({ data: { ...shared, enterpriseId: "dz-tenant-a", conversationScope: "employee-a" } });
      await tx.wecomSmartReplyResult.create({ data: { ...shared, enterpriseId: "dz-tenant-a", conversationScope: "employee-b" } });
      await tx.wecomSmartReplyResult.create({ data: { ...shared, enterpriseId: "dz-tenant-b", customerId: "dz-tenant-b-customer", conversationScope: "employee-a" } });
      assert.equal(await tx.wecomSmartReplyResult.count({ where: { enterpriseId: "dz-tenant-a", customerId: shared.customerId, conversationScope: "employee-a" } }), 1);
      assert.equal(await tx.wecomSmartReplyResult.count({ where: { enterpriseId: "dz-tenant-a", customerId: shared.customerId, conversationScope: "employee-b" } }), 1);
      assert.equal(await tx.wecomSmartReplyResult.count({ where: { enterpriseId: "dz-tenant-b", conversationScope: "employee-a" } }), 1);
      assert.equal(await tx.wecomSmartReplyResult.count({ where: { enterpriseId: "dz-tenant-a", customerId: "dz-tenant-b-customer" } }), 0);
      throw sentinel;
    });
  } catch (error) {
    if (error !== sentinel) throw error;
  }
}

async function rollbackTest() {
  const root = path.resolve(__dirname, "..");
  const rollback = fs.readFileSync(path.join(root, "prisma/migrations/20261011000100_datazone_conversation_scope/rollback.sql"), "utf8");
  const migration = fs.readFileSync(path.join(root, "prisma/migrations/20261011000100_datazone_conversation_scope/migration.sql"), "utf8");
  const guard = rollback.match(/DO \$\$[\s\S]*?END \$\$;/)?.[0];
  assert.ok(guard, "rollback guard missing");
  await prisma.$executeRawUnsafe(guard);
  for (const statement of rollback.slice(guard.length).split(";").map(value => value.trim()).filter(Boolean)) await prisma.$executeRawUnsafe(statement);
  const absent = await prisma.$queryRawUnsafe(`SELECT count(*)::int AS count FROM information_schema.columns WHERE table_name='WecomSmartReplyResult' AND column_name='conversationScope'`);
  assert.equal(absent[0].count, 0);
  for (const statement of migration.split(";").map(value => value.replace(/^\s*--.*$/gm, "").trim()).filter(Boolean)) await prisma.$executeRawUnsafe(statement);
  const restored = await prisma.$queryRawUnsafe(`SELECT count(*)::int AS count FROM information_schema.columns WHERE table_name='WecomSmartReplyResult' AND column_name='conversationScope'`);
  assert.equal(restored[0].count, 1);
}

(async () => {
  await isolationTest();
  await rollbackTest();
  console.log(JSON.stringify({ suite: "DATAZONE_DATABASE_ISOLATION", status: "PASS", tenantEmployeeCustomerIsolation: "PASS", migrationRollbackReapply: "PASS", formalDataUsed: false }));
})().finally(() => prisma.$disconnect());
