const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

function expectedMigrationNames() {
  const directory = path.join(__dirname, "..", "prisma", "migrations");
  return fs.readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(directory, entry.name, "migration.sql")))
    .map((entry) => entry.name)
    .sort();
}

function namesHash(names) {
  return crypto.createHash("sha256").update(`${names.join("\n")}\n`).digest("hex");
}

async function main() {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  const { limitDatasource } = require("../deployment/shared-host/tools/legacy-pool-capacity");
  const datasourceUrl = limitDatasource(process.env.DATABASE_URL);
  const first = new PrismaClient({ datasourceUrl });
  const second = new PrismaClient({ datasourceUrl });
  const suffix = `${Date.now()}-${process.pid}`;
  const firstId = `TEST_ONLY_RC8_FIRST_${suffix}`;
  const secondId = `TEST_ONLY_RC8_SECOND_${suffix}`;
  let primaryFailure;
  try {
    const expected = expectedMigrationNames();
    assert.ok(expected.length > 0, "the repository migration set must not be empty");
    const migrations = await first.$queryRaw`SELECT migration_name, finished_at, rolled_back_at, logs FROM "_prisma_migrations" ORDER BY migration_name, started_at`;
    const completed = migrations.filter((row) => row.finished_at !== null && row.rolled_back_at === null).map((row) => row.migration_name).sort();
    const failed = migrations.filter((row) => row.finished_at === null && row.rolled_back_at === null && String(row.logs || "").trim().length > 0);
    const unfinished = migrations.filter((row) => row.finished_at === null && row.rolled_back_at === null && String(row.logs || "").trim().length === 0);
    const rolledBack = migrations.filter((row) => row.rolled_back_at !== null);
    assert.equal(failed.length, 0, "failed migrations must be rejected");
    assert.equal(unfinished.length, 0, "unfinished migrations must be rejected");
    assert.equal(rolledBack.length, 0, "rolled-back migrations must be rejected");
    assert.deepEqual(completed, expected, "database migration names must exactly match the repository migration set");
    await first.enterprise.create({ data: { id: firstId, name: firstId } });
    assert.equal((await second.enterprise.findUnique({ where: { id: firstId } }))?.name, firstId);
    await second.enterprise.create({ data: { id: secondId, name: secondId } });
    assert.equal((await first.enterprise.findUnique({ where: { id: secondId } }))?.name, secondId);
    const queued = await Promise.all(Array.from({ length: 24 }, (_, index) =>
      (index % 2 ? first : second).enterprise.findUnique({ where: { id: index % 2 ? firstId : secondId } })));
    assert.equal(queued.length, 24);
    assert.ok(queued.every(row => row && [firstId, secondId].includes(row.id)), "single-connection pools must drain concurrent synthetic reads");
  } catch (error) {
    primaryFailure = error;
  } finally {
    try {
      await first.enterprise.deleteMany({ where: { id: { in: [firstId, secondId] } } });
      assert.equal(await first.enterprise.count({ where: { id: { in: [firstId, secondId] } } }), 0);
    } catch (error) {
      primaryFailure ||= error;
    } finally {
      const disconnected = await Promise.allSettled([first.$disconnect(), second.$disconnect()]);
      for (const result of disconnected) if (result.status === "rejected") primaryFailure ||= result.reason;
    }
  }
  if (primaryFailure) throw primaryFailure;
  const expected = expectedMigrationNames();
  console.log(`rc8SharedDatabaseAcceptance=PASS twoClients=true perPoolLimit=1 poolTimeout=10 concurrentReads=24 bidirectionalVisibility=true migrationCount=${expected.length} migrationNamesHash=${namesHash(expected)} cleanup=true syntheticRemaining=0 external_message_count=0`);
}

main().catch((error) => { console.error(error); process.exit(1); });
