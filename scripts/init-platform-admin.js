const assert = require("node:assert/strict");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");

const prisma = new PrismaClient();
const credentials = loadTypescriptModule(path.join(__dirname, "../lib/auth/production-credentials.ts"));

async function main() {
  assert.equal(process.env.PLATFORM_ADMIN_INIT_CONFIRM, "CREATE_FIRST_PLATFORM_ADMIN", "Explicit initialization confirmation is required");
  const name = (process.env.PLATFORM_ADMIN_NAME || "").trim();
  const email = (process.env.PLATFORM_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.PLATFORM_ADMIN_PASSWORD || "";
  assert(name && name.length <= 80, "PLATFORM_ADMIN_NAME is required and must be at most 80 characters");
  assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 320, "PLATFORM_ADMIN_EMAIL is invalid");
  assert(password.length >= credentials.MINIMUM_USER_PASSWORD_LENGTH && password.length <= credentials.MAXIMUM_USER_PASSWORD_LENGTH, "PLATFORM_ADMIN_PASSWORD length is invalid");
  const passwordHash = await credentials.hashUserPassword(password);
  const administrator = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtextextended('marketclaw:first-platform-admin', 0))`;
    await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtextextended(${`marketclaw:account-email:${email}`}, 0))`;
    const existingCount = await tx.platformAdmin.count();
    assert.equal(existingCount, 0, "A platform administrator already exists; bootstrap is first-account only");
    const enterpriseUserCollision = await tx.user.findUnique({ where: { email }, select: { id: true } });
    assert.equal(enterpriseUserCollision, null, "Email is already used by an enterprise account");
    return tx.platformAdmin.create({ data: { name, email, passwordHash }, select: { id: true, email: true, enabled: true } });
  });
  console.log(JSON.stringify({ status: "FIRST_PLATFORM_ADMIN_CREATED", id: administrator.id, email: administrator.email, enabled: administrator.enabled, secretEmitted: false }));
}

main().finally(() => prisma.$disconnect()).catch(error => { console.error(error.message); process.exit(1); });
