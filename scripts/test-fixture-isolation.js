const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "scripts", "http-loop-acceptance.js"), "utf8");
const actionLogFormSource = fs.readFileSync(path.join(root, "components", "action-log-form.tsx"), "utf8");
const fixtureId = "test-cnas-sales-http-loop";
const prisma = new PrismaClient();

async function main() {
  assert.match(source, /fixtureCustomerId\s*=\s*"test-cnas-sales-http-loop"/);
  assert.match(source, /initial\.customers\.find\(item=>item\.id===fixtureCustomerId\)/);
  assert.doesNotMatch(source, /const customer=initial\.customers\[0\]/);
  assert.match(source, /lead001Unchanged:true/);
  assert.doesNotMatch(actionLogFormSource, /customerId:\s*"lead-001"/);
  const fixtureCustomerCount = await prisma.customer.count({ where: { id: fixtureId } });
  const fixtureRecordCount = await prisma.battleRecord.count({ where: { customerId: fixtureId } });
  assert.equal(fixtureCustomerCount, 0, "dedicated fixture customer must be cleaned after acceptance");
  assert.equal(fixtureRecordCount, 0, "dedicated fixture action logs must be cleaned after acceptance");
  console.log(JSON.stringify({ status: "PASS", fixtureId, fixtureCustomerCount, fixtureRecordCount, lead001WritePathRemoved: true, unusedActionLogFormHardcodeRemoved: true }));
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
