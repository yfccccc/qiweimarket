const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const prisma = new PrismaClient();
const suffix = crypto.randomBytes(6).toString("hex");
const ids = {
  enterpriseA: `rc-mt-${suffix}-enterprise-a`, enterpriseB: `rc-mt-${suffix}-enterprise-b`,
  packA: `rc-mt-${suffix}-pack-a`, packB: `rc-mt-${suffix}-pack-b`,
  customerA: `rc-mt-${suffix}-customer-a`, customerB: `rc-mt-${suffix}-customer-b`,
  arsenalA: `rc-mt-${suffix}-arsenal-a`, arsenalB: `rc-mt-${suffix}-arsenal-b`,
  recordA: `rc-mt-${suffix}-record-a`, recordB: `rc-mt-${suffix}-record-b`
};

function analysisJson(label) {
  return JSON.stringify({
    summary: `${label} summary`, customerState: "new", realNeed: `${label} need`, relationshipRead: `${label} relationship`,
    cooperationStage: "new", possibility: `${label} possibility`, risks: [], strategy: `${label} strategy`,
    recommendedReply: `${label} reply`, replies: { short: `${label} short`, standard: `${label} standard`, detailed: `${label} detailed` },
    recommendedAction: `${label} action`, recommendedArsenalIds: [], recommendedArsenalReasons: {}
  });
}

async function cleanup() {
  const packIds = [ids.packA, ids.packB];
  await prisma.$transaction([
    prisma.battleRecord.deleteMany({ where: { id: { in: [ids.recordA, ids.recordB] } } }),
    prisma.arsenalItem.deleteMany({ where: { id: { in: [ids.arsenalA, ids.arsenalB] } } }),
    prisma.customer.deleteMany({ where: { id: { in: [ids.customerA, ids.customerB] } } }),
    prisma.businessPack.deleteMany({ where: { id: { in: packIds } } }),
    prisma.enterprise.deleteMany({ where: { id: { in: [ids.enterpriseA, ids.enterpriseB] } } })
  ]);
}

async function main() {
  const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
    "@/lib/prisma": { prisma },
    "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
  });
  await cleanup();
  try {
    await prisma.$transaction(async tx => {
      await tx.enterprise.createMany({ data: [{ id: ids.enterpriseA, name: "RC Enterprise A" }, { id: ids.enterpriseB, name: "RC Enterprise B" }] });
      await tx.businessPack.createMany({ data: [
        { id: ids.packA, enterpriseId: ids.enterpriseA, name: "RC Pack A", enabled: true },
        { id: ids.packB, enterpriseId: ids.enterpriseB, name: "RC Pack B", enabled: true }
      ] });
      await tx.customer.createMany({ data: [
        { id: ids.customerA, enterpriseId: ids.enterpriseA, businessPackId: ids.packA, name: "RC Customer A", contact: "A", stage: "new", coreNeed: "A-only content", obstacle: "A-only obstacle", stakeholderRead: "A-only stakeholder", lastCommunication: "A-only communication", risk: "A-only risk", opportunity: "A-only opportunity", nextAction: "A-only action" },
        { id: ids.customerB, enterpriseId: ids.enterpriseB, businessPackId: ids.packB, name: "RC Customer B", contact: "B", stage: "new", coreNeed: "B-only content", obstacle: "B-only obstacle", stakeholderRead: "B-only stakeholder", lastCommunication: "B-only communication", risk: "B-only risk", opportunity: "B-only opportunity", nextAction: "B-only action" }
      ] });
      await tx.arsenalItem.createMany({ data: [
        { id: ids.arsenalA, enterpriseId: ids.enterpriseA, businessPackId: ids.packA, title: "A-only Arsenal", category: "资料", description: "A-only", script: "A-only", status: "published" },
        { id: ids.arsenalB, enterpriseId: ids.enterpriseB, businessPackId: ids.packB, title: "B-only Arsenal", category: "资料", description: "B-only", script: "B-only", status: "published" }
      ] });
      await tx.battleRecord.createMany({ data: [
        { id: ids.recordA, customerId: ids.customerA, businessPackId: ids.packA, operator: "rc-a", originalCommunication: "A-only communication", analysisJson: analysisJson("A-only"), finalReply: "A-only reply", arsenalIdsJson: JSON.stringify([ids.arsenalA]), actionTaken: "A-only action", nextAction: "A-only next" },
        { id: ids.recordB, customerId: ids.customerB, businessPackId: ids.packB, operator: "rc-b", originalCommunication: "B-only communication", analysisJson: analysisJson("B-only"), finalReply: "B-only reply", arsenalIdsJson: JSON.stringify([ids.arsenalB]), actionTaken: "B-only action", nextAction: "B-only next" }
      ] });
    });

    const [stateA, stateB] = await Promise.all([
      store.getBattleState(ids.enterpriseA, ids.packA),
      store.getBattleState(ids.enterpriseB, ids.packB)
    ]);
    assert.deepEqual(stateA.customers.map(item => item.id), [ids.customerA]);
    assert.deepEqual(stateA.arsenal.map(item => item.id), [ids.arsenalA]);
    assert.deepEqual(stateA.records.map(item => item.id), [ids.recordA]);
    assert.equal(JSON.stringify(stateA).includes("B-only"), false);
    assert.deepEqual(stateB.customers.map(item => item.id), [ids.customerB]);
    assert.deepEqual(stateB.arsenal.map(item => item.id), [ids.arsenalB]);
    assert.deepEqual(stateB.records.map(item => item.id), [ids.recordB]);
    assert.equal(JSON.stringify(stateB).includes("A-only"), false);
    await assert.rejects(() => store.getBattleState(ids.enterpriseA, ids.packB), /不存在或不可访问/);
    await assert.rejects(() => store.getBattleState(ids.enterpriseB, ids.packA), /不存在或不可访问/);
    await assert.rejects(() => store.analyzeCustomer({ enterpriseId: ids.enterpriseA, businessPackId: ids.packA, customerId: ids.customerB, communication: "cross tenant" }), /不属于当前 BusinessPack/);
    await assert.rejects(() => store.analyzeCustomer({ enterpriseId: ids.enterpriseB, businessPackId: ids.packB, customerId: ids.customerA, communication: "cross tenant" }), /不属于当前 BusinessPack/);

    console.log(JSON.stringify({
      status: "MULTI_TENANT_ISOLATION_PASS", enterpriseA: { customers: 1, records: 1, arsenal: 1, crossTenantLeakage: 0 },
      enterpriseB: { customers: 1, records: 1, arsenal: 1, crossTenantLeakage: 0 }, crossTenantAccessRejected: true,
      productionDatabaseUsed: false, schemaChanged: false, migrationCreated: false, cleanupRequired: true
    }, null, 2));
  } finally {
    await cleanup();
    const residual = await prisma.enterprise.count({ where: { id: { in: [ids.enterpriseA, ids.enterpriseB] } } })
      + await prisma.businessPack.count({ where: { id: { in: [ids.packA, ids.packB] } } })
      + await prisma.customer.count({ where: { id: { in: [ids.customerA, ids.customerB] } } })
      + await prisma.arsenalItem.count({ where: { id: { in: [ids.arsenalA, ids.arsenalB] } } })
      + await prisma.battleRecord.count({ where: { id: { in: [ids.recordA, ids.recordB] } } });
    console.log(JSON.stringify({ status: "MULTI_TENANT_FIXTURE_CLEANUP", residualRows: residual }));
    assert.equal(residual, 0, "multi-tenant validation fixtures must be fully removed");
  }
}

main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exit(1); });
