const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { TARGETS, hashPassword, recover } = require("./recover-yuanpei-accounts");
const url = new URL(process.env.DATABASE_URL || "");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.port, "55441");
assert.equal(url.pathname, "/recovery_qa");
assert(process.env.RECOVERY_QA_SECRET?.length >= 32);
const password = (target, phase) => crypto.createHmac("sha256", process.env.RECOVERY_QA_SECRET).update(phase + target.email).digest("base64url");
const input = { confirm: "RECOVER_TWO_PINNED_YUANPEI_USERS", accounts: TARGETS.map(target => ({ ...target, password: password(target, "new") })) };
const prisma = new PrismaClient();
async function worker() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [require.resolve("./recover-yuanpei-accounts")], { env: process.env, stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", chunk => output += chunk);
    child.stderr.on("data", chunk => output += chunk);
    child.on("error", reject);
    child.on("close", code => {
      for (const account of input.accounts) assert(!output.includes(account.password));
      resolve(code);
    });
    child.stdin.end(JSON.stringify(input));
  });
}
async function main() {
  if (!process.argv.includes("--images")) {
    assert.equal(await prisma.user.count(), 0, "Dedicated QA database must be empty");
    await prisma.enterprise.create({ data: { id: "TENANT_001", name: "Local recovery QA only" } });
    await prisma.enterprise.create({ data: { id: "OTHER_QA", name: "Other local QA" } });
    for (const target of TARGETS) await prisma.user.create({ data: { ...target, name: "Local QA", passwordHash: await hashPassword(password(target, "old")) } });
    await prisma.user.create({ data: { id: "untouched", enterpriseId: "OTHER_QA", email: "untouched@local.invalid", name: "Other", role: "sales", enabled: true } });
    const before = await prisma.user.findMany({ orderBy: { id: "asc" } });
    // Fail on the second write: PostgreSQL must roll back the first password/version update.
    await prisma.$executeRawUnsafe(`CREATE FUNCTION recovery_qa_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = 'cmt97yuna0001qp0qp1narbhv' THEN RAISE EXCEPTION 'QA_INJECTED_WRITE_FAILURE'; END IF; RETURN NEW; END $$`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER recovery_qa_failure BEFORE UPDATE ON "User" FOR EACH ROW EXECUTE FUNCTION recovery_qa_fail()`);
    assert.notEqual(await worker(), 0);
    assert.deepEqual(await prisma.user.findMany({ orderBy: { id: "asc" } }), before);
    await prisma.$executeRawUnsafe(`DROP TRIGGER recovery_qa_failure ON "User"`);
    await prisma.$executeRawUnsafe(`DROP FUNCTION recovery_qa_fail()`);
    await prisma.user.update({ where: { id: TARGETS[1].id }, data: { enterpriseId: "OTHER_QA" } });
    assert.notEqual(await worker(), 0);
    assert.equal((await prisma.user.findUnique({ where: { id: TARGETS[0].id } })).authVersion, 0);
    await prisma.user.update({ where: { id: TARGETS[1].id }, data: { enterpriseId: "TENANT_001" } });
    assert.deepEqual((await Promise.all([worker(), worker()])).sort(), [0, 1]);
    for (const target of TARGETS) {
      const row = await prisma.user.findUnique({ where: { id: target.id } });
      for (const key of Object.keys(target)) assert.equal(row[key], target[key]);
      assert.equal(row.authVersion, 1);
    }
    assert.deepEqual(await prisma.user.findUnique({ where: { id: "untouched" } }), before.find(user => user.id === "untouched"));
    console.log("POSTGRES_RECOVERY_PASS: real row locks across independent processes; atomic rollback; identity mismatch rejected; other tenant unchanged");
  } else {
    const bases = ["http://127.0.0.1:33403", "http://127.0.0.1:33413"];
    await prisma.businessPack.upsert({ where: { id: "recovery-qa-pack" }, update: {}, create: { id: "recovery-qa-pack", enterpriseId: "TENANT_001", name: "Local recovery QA", enabled: true } });
    // Reset only the dedicated local QA fixture, never production.
    for (const target of TARGETS) await prisma.user.update({ where: { id: target.id }, data: { authVersion: 0, passwordHash: await hashPassword(password(target, "old")) } });
    async function login(base, target, phase, status) {
      const response = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: target.email, password: password(target, phase) }) });
      assert.equal(response.status, status);
      return (response.headers.get("set-cookie") || "").split(";")[0];
    }
    const old = [];
    for (const base of bases) for (const target of TARGETS) old.push({ base, target, cookie: await login(base, target, "old", 200) });
    assert.equal(await worker(), 0);
    for (const { base, target, cookie } of old) {
      assert.equal((await fetch(base + "/api/state", { headers: { cookie } })).status, 401);
      await login(base, target, "old", 401);
      const fresh = await login(base, target, "new", 200);
      for (const reader of bases) {
        assert.equal((await fetch(reader + "/api/state", { headers: { cookie: fresh } })).status, 200);
        assert.equal((await fetch(reader + "/api/admin", { headers: { cookie: fresh } })).status, target.role === "admin" ? 200 : 403);
      }
    }
    assert.equal((await prisma.user.findUnique({ where: { id: "untouched" } })).authVersion, 0);
    console.log("FIXED_IMAGES_RECOVERY_PASS: both images reject old passwords and real pre-recovery login sessions; fresh logins and cross-image cookies pass; role boundaries preserved");
  }
}
main().catch(error => { console.error("RECOVERY_QA_FAILED", error instanceof assert.AssertionError ? error.message : "database-or-request-failure"); process.exitCode = 1; }).finally(() => prisma.$disconnect());
