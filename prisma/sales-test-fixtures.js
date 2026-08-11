const { PrismaClient } = require("@prisma/client");
const payload = require("../lib/sales/sales-business-assets");
const { loadBusinessPack } = require("../lib/business-pack-loader");
const { assertLocalTestFixtureTarget } = require("./cnas-test-fixtures");

async function loadSalesTestFixtures(prisma) {
  assertLocalTestFixtureTarget();
  const enterprise = await prisma.enterprise.findUnique({ where: { id: payload.enterpriseId }, select: { id: true } });
  if (!enterprise) throw new Error("Local test enterprise is unavailable");

  const existingPack = await prisma.businessPack.findUnique({ where: { id: payload.businessPackId } });
  if (existingPack && (existingPack.enterpriseId !== payload.enterpriseId || !existingPack.name.includes("本地测试"))) {
    throw new Error(`Refusing to overwrite non-test BusinessPack ${payload.businessPackId}`);
  }
  for (const fixture of payload.customers) {
    const existing = await prisma.customer.findUnique({ where: { id: fixture.id } });
    if (existing && (existing.businessPackId !== payload.businessPackId || !existing.name.startsWith("测试客户"))) {
      throw new Error(`Refusing to overwrite non-test customer ${fixture.id}`);
    }
  }

  const result = await loadBusinessPack(prisma, payload);
  return { ...result, fixtureCustomerIds: payload.customers.map(item => item.id), localTestOnly: true };
}

async function main() {
  const prisma = new PrismaClient();
  try {
    console.log(JSON.stringify(await loadSalesTestFixtures(prisma)));
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { loadSalesTestFixtures };
