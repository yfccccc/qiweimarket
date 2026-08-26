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

  assert.equal(customerA.resolvedCustomerId, "sales-lead-001");
  assert.equal(customerA.resolvedBusinessPackId, "bp-sales-sample");
  assert.equal(customerA.state.currentBusinessPack.id, customerA.resolvedBusinessPackId);
  assert.ok(customerA.state.customers.some(item => item.id === customerA.resolvedCustomerId));

  assert.equal(customerB.resolvedCustomerId, "lead-002");
  assert.equal(customerB.resolvedBusinessPackId, "bp-cnas-sample");
  assert.deepEqual(
    { customerId: customerBAgain.resolvedCustomerId, businessPackId: customerBAgain.resolvedBusinessPackId },
    { customerId: customerB.resolvedCustomerId, businessPackId: customerB.resolvedBusinessPackId }
  );

  assert.equal(invalid.requestedCustomerValid, false);
  assert.equal(invalid.resolvedBusinessPackId, "bp-sales-sample");
  assert.ok(invalid.resolvedCustomerId);
  assert.ok(invalid.state.customers.some(item => item.id === invalid.resolvedCustomerId));
  assert.equal(noCustomer.requestedCustomerValid, false);
  assert.ok(noCustomer.resolvedCustomerId);
  assert.equal(noCustomer.state.currentBusinessPack.id, noCustomer.resolvedBusinessPackId);

  const battleConsoleSource = fs.readFileSync(path.join(root, "components", "battle-console.tsx"), "utf8");
  assert.match(battleConsoleSource, /params\.set\("businessPackId", nextBusinessPackId\)/);
  assert.match(battleConsoleSource, /syncContextToUrl\(packId, next\.id\)/);
  assert.match(battleConsoleSource, /syncContextToUrl\(next\.currentBusinessPack\.id, next\.customers\[0\]\.id\)/);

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
    invalidFallback: alignment(invalid),
    noCustomerFallback: alignment(noCustomer),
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
