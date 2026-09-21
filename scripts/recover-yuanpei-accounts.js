// One-time recovery for the two owner-approved, identity-pinned existing users.
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const derive = promisify(crypto.pbkdf2);
const TARGETS = Object.freeze([
  { id: "tenant001-bootstrap-admin", enterpriseId: "TENANT_001", email: "cnas-preprod-acceptance@example.invalid", role: "admin", enabled: true },
  { id: "cmt97yuna0001qp0qp1narbhv", enterpriseId: "TENANT_001", email: "tenant001-sales-test-only@example.invalid", role: "sales", enabled: true }
]);
function assertTarget(user, target) {
  if (!user || Object.keys(target).some(key => user[key] !== target[key]) || user.authVersion !== 0) {
    throw new Error("RECOVERY_TARGET_MISMATCH_OR_ALREADY_RECOVERED");
  }
}
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await derive(password, salt, 310000, 32, "sha256");
  return `pbkdf2-sha256$310000$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}
async function recover(prisma, input) {
  if (input?.confirm !== "RECOVER_TWO_PINNED_YUANPEI_USERS" || !Array.isArray(input.accounts) || input.accounts.length !== 2) throw new Error("RECOVERY_INPUT_REJECTED");
  const hashes = [];
  for (const [index, target] of TARGETS.entries()) {
    const account = input.accounts[index];
    if (Object.keys(target).some(key => account?.[key] !== target[key]) || typeof account.password !== "string" || account.password.length < 32 || account.password.length > 512) throw new Error("RECOVERY_INPUT_REJECTED");
    hashes.push(await hashPassword(account.password));
  }
  if (input.accounts[0].password === input.accounts[1].password) throw new Error("DISTINCT_PASSWORDS_REQUIRED");
  return prisma.$transaction(async tx => {
    // Fixed order and transaction-held row locks prevent concurrent recovery.
    for (const target of TARGETS) {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${target.id} FOR UPDATE`;
      assertTarget(await tx.user.findUnique({ where: { id: target.id }, select: { id: true, enterpriseId: true, email: true, role: true, enabled: true, authVersion: true } }), target);
      if (await tx.platformAdmin.findUnique({ where: { email: target.email }, select: { id: true } })) throw new Error("PLATFORM_ACCOUNT_COLLISION");
    }
    for (const [index, target] of TARGETS.entries()) {
      const result = await tx.user.updateMany({ where: { ...target, authVersion: 0 }, data: { passwordHash: hashes[index], authVersion: 1 } });
      if (result.count !== 1) throw new Error("RECOVERY_CONCURRENT_CHANGE");
    }
    return { status: "RECOVERED", accounts: TARGETS.map(target => ({ ...target, authVersion: 1 })), secretEmitted: false };
  }, { maxWait: 10000, timeout: 10000 });
}
module.exports = { TARGETS, recover, assertTarget, hashPassword };
if (require.main === module) {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", chunk => {
    raw += chunk;
    if (Buffer.byteLength(raw) > 8192) { process.stderr.write("RECOVERY_INPUT_TOO_LARGE\n"); process.exit(1); }
  });
  process.stdin.on("end", async () => {
    const { PrismaClient } = require("@prisma/client");
    const prisma = new PrismaClient();
    let input;
    try {
      input = JSON.parse(raw); raw = "";
      console.log(JSON.stringify(await recover(prisma, input)));
    } catch { console.error("RECOVERY_FAILED_NO_SECRET_OUTPUT"); process.exitCode = 1; }
    finally { raw = ""; if (input?.accounts) for (const account of input.accounts) account.password = ""; await prisma.$disconnect(); }
  });
}
