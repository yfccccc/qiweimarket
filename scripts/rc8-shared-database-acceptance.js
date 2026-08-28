const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");

async function main() {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  const first = new PrismaClient();
  const second = new PrismaClient();
  const suffix = `${Date.now()}-${process.pid}`;
  const firstId = `TEST_ONLY_RC8_FIRST_${suffix}`;
  const secondId = `TEST_ONLY_RC8_SECOND_${suffix}`;
  try {
    const migrations = await first.$queryRaw`SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    assert.equal(migrations[0].count, 10, "RC10 must use the reviewed ten-migration database");
    await first.enterprise.create({ data: { id: firstId, name: firstId } });
    assert.equal((await second.enterprise.findUnique({ where: { id: firstId } }))?.name, firstId);
    await second.enterprise.create({ data: { id: secondId, name: secondId } });
    assert.equal((await first.enterprise.findUnique({ where: { id: secondId } }))?.name, secondId);
  } finally {
    await first.enterprise.deleteMany({ where: { id: { in: [firstId, secondId] } } }).catch(() => undefined);
    await Promise.all([first.$disconnect(), second.$disconnect()]);
  }
  console.log("rc8SharedDatabaseAcceptance=PASS twoClients=true bidirectionalVisibility=true migrationCount=10 cleanup=true");
}

main().catch((error) => { console.error(error); process.exit(1); });
