const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { businessPackId, enterpriseId, testCustomers } = require("../lib/cnas/cnas-business-assets");

const root = path.resolve(__dirname, "..");

function readLocalValue(key) {
  if (process.env[key]) return process.env[key];
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) return "";
  const match = fs.readFileSync(envPath, "utf8").match(new RegExp(`^\\s*${key}\\s*=\\s*["']?([^"'\\r\\n]+)["']?`, "m"));
  return match?.[1]?.trim() || "";
}

function assertLocalTestFixtureTarget() {
  if (process.env.NODE_ENV === "production") throw new Error("CNAS test fixtures are forbidden in production");
  const authMode = readLocalValue("AUTH_MODE");
  if (authMode !== "test" && authMode !== "disabled") throw new Error("CNAS test fixtures require local test auth mode");
  const databaseUrl = readLocalValue("DATABASE_URL");
  const parsed = new URL(databaseUrl);
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") throw new Error("CNAS test fixtures require a local database");
}

async function loadCnasTestFixtures(prisma) {
  assertLocalTestFixtureTarget();
  const [enterprise, pack] = await Promise.all([
    prisma.enterprise.findUnique({ where: { id: enterpriseId }, select: { id: true } }),
    prisma.businessPack.findUnique({ where: { id: businessPackId }, select: { id: true, enterpriseId: true, enabled: true } })
  ]);
  if (!enterprise || !pack || pack.enterpriseId !== enterprise.id || !pack.enabled) throw new Error("Approved CNAS BusinessPack target is unavailable");

  const lead001Before = await prisma.customer.findUniqueOrThrow({ where: { id: "lead-001" } });
  for (const fixture of testCustomers) {
    const existing = await prisma.customer.findUnique({ where: { id: fixture.id } });
    if (existing && (!existing.name.startsWith("测试客户") || existing.enterpriseId !== enterpriseId || existing.businessPackId !== businessPackId)) {
      throw new Error(`Refusing to overwrite non-test customer ${fixture.id}`);
    }
    await prisma.customer.upsert({
      where: { id: fixture.id },
      update: { ...fixture, enterpriseId, businessPackId },
      create: { ...fixture, enterpriseId, businessPackId }
    });
  }
  const lead001After = await prisma.customer.findUniqueOrThrow({ where: { id: "lead-001" } });
  if (JSON.stringify(lead001After) !== JSON.stringify(lead001Before)) throw new Error("lead-001 changed while loading CNAS test fixtures");
  return { businessPackId, fixtureCustomerIds: testCustomers.map(item => item.id), lead001Unchanged: true };
}

async function main() {
  const prisma = new PrismaClient();
  try {
    console.log(JSON.stringify(await loadCnasTestFixtures(prisma)));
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

module.exports = { assertLocalTestFixtureTarget, loadCnasTestFixtures };
