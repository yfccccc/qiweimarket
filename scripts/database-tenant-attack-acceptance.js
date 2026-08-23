const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { loadBusinessPack } = require("../lib/business-pack-loader");

const databaseUrl = process.env.DATABASE_URL || "";
if (!databaseUrl) throw new Error("DATABASE_URL is required");
const parsedDatabaseUrl = new URL(databaseUrl);
const databaseName = parsedDatabaseUrl.pathname.replace(/^\//, "");
if (!new Set(["127.0.0.1", "localhost", "postgres"]).has(parsedDatabaseUrl.hostname)
  || !/(acceptance|marketclaw_ci|marketclaw_gate|release[_-]?gate|tenant|test|rc4|rc5)/i.test(databaseName)) {
  throw new Error("DATABASE_TENANT_ATTACK_ACCEPTANCE_REFUSES_NON_TEST_DATABASE");
}

const prisma = new PrismaClient();
const suffix = crypto.randomBytes(6).toString("hex");
const ids = {
  enterpriseA: `db-tenant-${suffix}-enterprise-a`,
  enterpriseB: `db-tenant-${suffix}-enterprise-b`,
  packA: `db-tenant-${suffix}-pack-a`,
  packB: `db-tenant-${suffix}-pack-b`,
  customerA: `db-tenant-${suffix}-customer-a`,
  customerB: `db-tenant-${suffix}-customer-b`,
  attackCustomer: `db-tenant-${suffix}-attack-customer`,
  validRecord: `db-tenant-${suffix}-valid-record`,
  attackRecord: `db-tenant-${suffix}-attack-record`,
  validArsenal: `db-tenant-${suffix}-valid-arsenal`,
  attackArsenal: `db-tenant-${suffix}-attack-arsenal`,
  validPhrase: `db-tenant-${suffix}-valid-phrase`,
  attackPhrase: `db-tenant-${suffix}-attack-phrase`,
  loaderCustomer: `db-tenant-${suffix}-loader-customer`
};

function customerData(id, enterpriseId, businessPackId, name) {
  return {
    id, enterpriseId, businessPackId, name, contact: "tenant attack acceptance", stage: "new",
    coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: ""
  };
}

function databaseRejected(error) {
  return error?.code === "P2003" || /foreign key constraint|violates foreign key/i.test(String(error?.message || error));
}

async function cleanup() {
  await prisma.$transaction([
    prisma.battleRecord.deleteMany({ where: { id: { in: [ids.validRecord, ids.attackRecord] } } }),
    prisma.arsenalItem.deleteMany({ where: { id: { in: [ids.validArsenal, ids.attackArsenal] } } }),
    prisma.replyPhrase.deleteMany({ where: { id: { in: [ids.validPhrase, ids.attackPhrase] } } }),
    prisma.customer.deleteMany({ where: { id: { in: [ids.customerA, ids.customerB, ids.attackCustomer, ids.loaderCustomer] } } }),
    prisma.businessPack.deleteMany({ where: { id: { in: [ids.packA, ids.packB] } } }),
    prisma.enterprise.deleteMany({ where: { id: { in: [ids.enterpriseA, ids.enterpriseB] } } })
  ]);
}

async function main() {
  await cleanup();
  try {
    await prisma.enterprise.createMany({ data: [
      { id: ids.enterpriseA, name: "Database Tenant Enterprise A" },
      { id: ids.enterpriseB, name: "Database Tenant Enterprise B" }
    ] });
    await prisma.businessPack.createMany({ data: [
      { id: ids.packA, enterpriseId: ids.enterpriseA, name: "Database Tenant Pack A", enabled: true },
      { id: ids.packB, enterpriseId: ids.enterpriseB, name: "Database Tenant Pack B", enabled: true }
    ] });

    await prisma.customer.create({ data: customerData(ids.customerA, ids.enterpriseA, ids.packA, "Customer A") });
    await prisma.customer.create({ data: customerData(ids.customerB, ids.enterpriseB, ids.packB, "Customer B") });

    await assert.rejects(
      () => prisma.customer.create({ data: customerData(ids.attackCustomer, ids.enterpriseA, ids.packB, "A Customer with B Pack") }),
      databaseRejected,
      "Database must reject Enterprise A Customer linked to Enterprise B BusinessPack"
    );
    await assert.rejects(
      () => prisma.customer.update({ where: { id: ids.customerA }, data: { businessPackId: ids.packB } }),
      databaseRejected,
      "Database must reject moving Enterprise A Customer to Enterprise B BusinessPack"
    );

    await prisma.arsenalItem.create({ data: {
      id: ids.validArsenal, enterpriseId: ids.enterpriseA, businessPackId: ids.packA,
      title: "Valid Arsenal A", category: "new", description: "", script: "", status: "published"
    } });
    await assert.rejects(
      () => prisma.arsenalItem.create({ data: {
        id: ids.attackArsenal, enterpriseId: ids.enterpriseA, businessPackId: ids.packB,
        title: "A Arsenal with B Pack", category: "new", description: "", script: "", status: "published"
      } }),
      databaseRejected,
      "Database must reject Enterprise A ArsenalItem linked to Enterprise B BusinessPack"
    );

    await prisma.replyPhrase.create({ data: {
      id: ids.validPhrase, enterpriseId: ids.enterpriseA, businessPackId: ids.packA,
      title: "Valid Phrase A", content: "Valid", enabled: true
    } });
    await assert.rejects(
      () => prisma.replyPhrase.create({ data: {
        id: ids.attackPhrase, enterpriseId: ids.enterpriseA, businessPackId: ids.packB,
        title: "A Phrase with B Pack", content: "Invalid", enabled: true
      } }),
      databaseRejected,
      "Database must reject Enterprise A ReplyPhrase linked to Enterprise B BusinessPack"
    );

    const recordBase = {
      customerId: ids.customerA, operator: "tenant-attack", originalCommunication: "acceptance",
      analysisJson: "{}", finalReply: "acceptance", arsenalIdsJson: "[]", actionTaken: "acceptance", nextAction: "acceptance"
    };
    await prisma.battleRecord.create({ data: { id: ids.validRecord, businessPackId: ids.packA, ...recordBase } });
    await assert.rejects(
      () => prisma.battleRecord.create({ data: { id: ids.attackRecord, businessPackId: ids.packB, ...recordBase } }),
      databaseRejected,
      "Database must reject Enterprise A BattleRecord linked to Enterprise B BusinessPack"
    );

    await assert.rejects(
      () => loadBusinessPack(prisma, {
        enterpriseId: ids.enterpriseB,
        businessPackId: ids.packA,
        name: "Loader must not move Pack A",
        customers: [customerData(ids.loaderCustomer, ids.enterpriseB, ids.packA, "Loader Attack")],
        documents: [],
        replies: []
      }),
      /belongs to another enterprise/,
      "Loader must reject an existing BusinessPack owned by another enterprise"
    );

    const [attackResidue, unchangedPack] = await Promise.all([
      prisma.customer.count({ where: { id: { in: [ids.attackCustomer, ids.loaderCustomer] } } }),
      prisma.businessPack.findUniqueOrThrow({ where: { id: ids.packA }, select: { enterpriseId: true, name: true } })
    ]);
    assert.equal(attackResidue, 0);
    assert.equal(unchangedPack.enterpriseId, ids.enterpriseA);
    assert.equal(unchangedPack.name, "Database Tenant Pack A");

    console.log(JSON.stringify({
      status: "DATABASE_TENANT_ATTACK_ACCEPTANCE_PASS",
      validCustomerAndPack: "PASS",
      crossTenantCustomerAndPack: "DATABASE_REJECT",
      crossTenantCustomerMutation: "DATABASE_REJECT",
      crossTenantBattleRecordAndPack: "DATABASE_REJECT",
      crossTenantArsenalAndPack: "DATABASE_REJECT",
      crossTenantReplyPhraseAndPack: "DATABASE_REJECT",
      loaderEnterpriseBoundary: "REJECT_AND_ROLLBACK",
      attackResidue: 0,
      productionDatabaseUsed: false
    }, null, 2));
  } finally {
    await cleanup();
    const residual = await prisma.enterprise.count({ where: { id: { in: [ids.enterpriseA, ids.enterpriseB] } } })
      + await prisma.businessPack.count({ where: { id: { in: [ids.packA, ids.packB] } } })
      + await prisma.customer.count({ where: { id: { in: [ids.customerA, ids.customerB, ids.attackCustomer, ids.loaderCustomer] } } })
      + await prisma.arsenalItem.count({ where: { id: { in: [ids.validArsenal, ids.attackArsenal] } } })
      + await prisma.replyPhrase.count({ where: { id: { in: [ids.validPhrase, ids.attackPhrase] } } })
      + await prisma.battleRecord.count({ where: { id: { in: [ids.validRecord, ids.attackRecord] } } });
    console.log(JSON.stringify({ status: "DATABASE_TENANT_ATTACK_CLEANUP", residualRows: residual }));
    assert.equal(residual, 0);
  }
}

main().finally(() => prisma.$disconnect()).catch(error => {
  console.error(error);
  process.exit(1);
});
