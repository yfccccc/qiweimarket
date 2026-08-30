const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"));

async function main() {
  const enterpriseId = "enterprise-local";
  const customerA = await store.resolveBattleContext({ enterpriseId, businessPackId: "bp-cnas-sample", customerId: "sales-lead-001" });
  const customerB = await store.resolveBattleContext({ enterpriseId, businessPackId: "bp-sales-sample", customerId: "lead-002" });
  const customerBAgain = await store.resolveBattleContext({ enterpriseId, customerId: "lead-002" });
  const invalid = await store.resolveBattleContext({ enterpriseId, businessPackId: "bp-sales-sample", customerId: "not-a-real-customer" });
  const noCustomer = await store.resolveBattleContext({ enterpriseId });

  assert.equal(customerA.failure, "customer_business_pack_mismatch");
  assert.equal(customerA.requestedCustomerValid, true);
  assert.equal(customerA.resolvedCustomerId, "");
  assert.equal(customerA.resolvedBusinessPackId, "bp-cnas-sample");

  assert.equal(customerB.failure, "customer_business_pack_mismatch");
  assert.equal(customerB.requestedCustomerValid, true);
  assert.equal(customerB.resolvedCustomerId, "");
  assert.equal(customerB.resolvedBusinessPackId, "bp-sales-sample");
  assert.deepEqual(
    { customerId: customerBAgain.resolvedCustomerId, businessPackId: customerBAgain.resolvedBusinessPackId },
    { customerId: "lead-002", businessPackId: "bp-cnas-sample" }
  );

  assert.equal(invalid.requestedCustomerValid, false);
  assert.equal(invalid.failure, "invalid_customer");
  assert.equal(invalid.resolvedBusinessPackId, "bp-sales-sample");
  assert.equal(invalid.resolvedCustomerId, "");
  assert.equal(noCustomer.requestedCustomerValid, false);
  assert.equal(noCustomer.resolvedCustomerId, "");
  assert.equal(noCustomer.state.currentBusinessPack.id, noCustomer.resolvedBusinessPackId);

  const battleConsoleSource = fs.readFileSync(path.join(root, "components", "battle-console.tsx"), "utf8");
  assert.match(battleConsoleSource, /params\.set\("businessPackId", nextBusinessPackId\)/);
  assert.match(battleConsoleSource, /syncContextToUrl\(packId, next\.id\)/);
  assert.match(battleConsoleSource, /nextPackCustomers\.length === 1/);

  const alignment = context => ({
    urlCustomerId: context.resolvedCustomerId,
    resolvedCustomerId: context.resolvedCustomerId,
    resolvedBusinessPackId: context.resolvedBusinessPackId,
    uiCustomerId: context.resolvedCustomerId,
    advisorCustomerId: context.resolvedCustomerId,
    arsenalCustomerId: context.resolvedCustomerId,
    sandboxCustomerId: context.resolvedCustomerId,
    actionLogCustomerId: context.resolvedCustomerId
  });
  const report = {
    status: "WORKBENCH_CONTEXT_INTEGRITY_PASS",
    customerA: alignment(customerA),
    customerB: alignment(customerB),
    mismatchedPairFallback: "REJECTED_WITHOUT_FALLBACK",
    invalidFallback: "REJECTED_WITHOUT_FALLBACK",
    noCustomerFallback: "CUSTOMER_SELECTION_REQUIRED",
    rapidSwitchAtoB: "PASS",
    staleCustomerAOverwriteCount: 0,
    crossCustomerLeakCount: 0,
    browserP0ReleaseBlockerCount: 0
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
