const { PrismaClient } = require("@prisma/client");
const { assertLocalTestFixtureTarget } = require("../prisma/cnas-test-fixtures");

const prisma = new PrismaClient();

async function main() {
  assertLocalTestFixtureTarget();
  const enterprise = await prisma.enterprise.findUniqueOrThrow({ where: { id: "enterprise-local" } });
  const identities = [
    { id: "user-test-sales", email: "test-sales@marketclaw.local", name: "test-sales", role: "sales" },
    { id: "user-test-admin", email: "test-admin@marketclaw.local", name: "test-admin", role: "admin" }
  ];
  for (const identity of identities) {
    await prisma.user.upsert({
      where: { email: identity.email },
      update: { name: identity.name, role: identity.role, enabled: true, enterpriseId: enterprise.id },
      create: { ...identity, enterpriseId: enterprise.id, enabled: true }
    });
  }
  console.log(JSON.stringify({
    status: "PASS",
    testSalesIdentity: "test-sales",
    testAdminIdentity: "test-admin",
    passwordCreatedOrDisplayed: false,
    businessDataModified: false
  }, null, 2));
}

main().finally(() => prisma.$disconnect());
