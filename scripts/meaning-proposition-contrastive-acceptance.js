const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const meaning = loadTypescriptModule(path.join(root, "lib", "sales", "meaning-units.ts"));
const store = loadTypescriptModule(path.join(root, "lib", "battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});

const negativeDrying = store.analyzeSalesSignals("现在烘不到位。");
const positiveDrying = store.analyzeSalesSignals("现在烘得挺到位。");
assert.equal(negativeDrying.signals.positiveFeedback, false);
assert.ok(negativeDrying.meaning.meaningUnits.some(item => item.polarity === "NEGATIVE" && item.family === "PROCESS_JUDGMENT"));
assert.ok(!positiveDrying.meaning.meaningUnits.some(item => item.polarity === "NEGATIVE"));

const pastCurrent = meaning.extractBusinessPropositions("原来60天，现在45天。");
const currentFuture = meaning.extractBusinessPropositions("现在60天，以后争取45天。");
assert.ok(pastCurrent.some(item => item.temporal === "PAST" && item.quantities.some(value => value.text === "60天")));
assert.ok(pastCurrent.some(item => item.temporal === "CURRENT" && item.quantities.some(value => value.text === "45天")));
assert.ok(currentFuture.some(item => item.temporal === "CURRENT" && item.quantities.some(value => value.text === "60天")));
assert.ok(currentFuture.some(item => item.temporal === "FUTURE" && item.quantities.some(value => value.text === "45天")));

const selfPurchase = meaning.extractBusinessPropositions("我们自己采购材料。");
const notSelfPurchase = meaning.extractBusinessPropositions("我们不自己采购材料。");
assert.ok(selfPurchase.some(item => item.predicate === "PURCHASE"));
assert.ok(notSelfPurchase.some(item => item.predicate === "DO_NOT_SELF_PURCHASE"));

const orderDriven = meaning.extractMeaningAnalysis("订单订什么材料就买什么材料。");
const stocked = meaning.extractMeaningAnalysis("我们常备大量材料库存。");
assert.ok(orderDriven.businessImplications.some(item => item.type === "ORDER_DEPENDENCY"));
assert.ok(!stocked.businessImplications.some(item => item.type === "ORDER_DEPENDENCY"));
assert.ok(stocked.businessImplications.some(item => item.type === "INVENTORY_STRATEGY"));

const strongNegative = meaning.extractMeaningAnalysis("有多远走多远。");
const futureOpportunity = meaning.extractMeaningAnalysis("有机会再合作。");
assert.ok(strongNegative.businessImplications.some(item => item.type === "STRONG_NEGATIVE_STANCE"));
assert.ok(!futureOpportunity.businessImplications.some(item => item.type === "STRONG_NEGATIVE_STANCE"));
assert.ok(futureOpportunity.meaningUnits.some(item => item.type === "WILLINGNESS"));

console.log(JSON.stringify({
  status: "MEANING_PROPOSITION_CONTRASTIVE_PASS",
  pairCount: 5,
  temporalModalityAccuracy: 100,
  negationBoundaryAccuracy: 100,
  businessPracticeContrastAccuracy: 100,
  stanceContrastAccuracy: 100
}, null, 2));
