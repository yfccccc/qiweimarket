const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const corpus = require("./fixtures/generalization-metamorphic-corpus");
const meaningSyntheticCorpus = require("./fixtures/meaning-synthetic-corpus");
const realLanguageCorpus = require("./fixtures/real-language-development-corpus");

const root = path.resolve(__dirname, "..");
const productRoots = ["lib", "components", "app"];
const extensions = new Set([".ts", ".tsx", ".js", ".jsx"]);

function walk(relative) {
  const absolute = path.join(root, relative);
  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap(entry => {
    const child = path.join(relative, entry.name);
    return entry.isDirectory() ? walk(child) : extensions.has(path.extname(entry.name)) ? [child] : [];
  });
}

const files = productRoots.flatMap(walk);
const sources = files.map(file => ({ file, source: fs.readFileSync(path.join(root, file), "utf8") }));
const combined = sources.map(item => item.source).join("\n");
const leakedSyntheticCases = corpus.cases
  .concat(meaningSyntheticCorpus.cases)
  .filter(item => item.text.replace(/\s/g, "").length >= 8)
  .filter(item => combined.includes(item.text));
const leakedConsumedRealCases = realLanguageCorpus.cases
  .filter(item => item.text.replace(/\s/g, "").length >= 8)
  .filter(item => combined.includes(item.text));
const caseLabelLeaks = sources.flatMap(item => [...item.source.matchAll(/\b(?:F\d{2}|H\d{2}|P\d{2}|C\d{1,2})\b/g)].map(match => `${item.file}:${match[0]}`));
const legacyFixturePathAllowlist = new Set();
const fixturePathLeaks = sources.flatMap(item => [...item.source.matchAll(/scripts[\\/]fixtures|holdout-generalization-acceptance|pilot-p0-factual-grounding-acceptance/g)].map(match => `${item.file}:${match[0]}`))
  .filter(item => !legacyFixturePathAllowlist.has(item));
const prohibitedExactPhrases = ["你们就是说的好听"];
const prohibitedPhraseLeaks = prohibitedExactPhrases.filter(phrase => combined.includes(phrase));
const exactSentenceBranchLeaks = sources.flatMap(item => [...item.source.matchAll(/(?:if|switch)\s*\([^\n]{0,120}(?:===|case)\s*["'`][^"'`]*[\u4e00-\u9fff][^"'`]*["'`]/g)]
  .filter(match => (match[0].match(/[\u4e00-\u9fff]/g) || []).length >= 8)
  .map(match => `${item.file}:${match[0]}`));
const expectedMappingLeaks = sources.flatMap(item => [...item.source.matchAll(/expectedMeaning|expectedIntentMap|expectedReplyMap|expectedAssetMap|allowedForRegression|holdoutConsumed/g)].map(match => `${item.file}:${match[0]}`));
const coreSource = fs.readFileSync(path.join(root, "lib", "battle-store.ts"), "utf8")
  + fs.readFileSync(path.join(root, "lib", "sales", "semantic-signals.ts"), "utf8");
// Count natural-language phrase rules, not technical identifier validation.
const anchoredRegexRuleCount = [...coreSource.matchAll(/\/[^/\r\n]*\^[^/\r\n]*\$[^/\r\n]*\/[gimyus]*/g)]
  .filter(match => /[\u4e00-\u9fff]/.test(match[0])).length;
const literalIncludesCount = [...coreSource.matchAll(/\.includes\(\s*["'`][^"'`]*[\u4e00-\u9fff][^"'`]*["'`]\s*\)/g)].length;

assert.equal(corpus.meta.classification, "SYNTHETIC");
assert.equal(corpus.meta.realPilot, false);
assert.equal(corpus.meta.holdout, false);
assert.deepEqual(leakedSyntheticCases, [], "Synthetic inputs must not leak into product code");
assert.deepEqual(leakedConsumedRealCases, [], "Consumed real-customer inputs must remain in tests/fixtures only");
assert.deepEqual(caseLabelLeaks, [], "Holdout/Pilot case labels must not leak into product code");
assert.deepEqual(fixturePathLeaks, [], "Fixture or acceptance paths must not enter product code");
assert.deepEqual(prohibitedPhraseLeaks, [], "Known customer/test phrases must not be exact-matched in product code");
assert.deepEqual(exactSentenceBranchLeaks, [], "Product code must not branch on exact customer sentences");
assert.deepEqual(expectedMappingLeaks, [], "Test expectation maps must not enter runtime product code");
assert.ok(anchoredRegexRuleCount <= 2, `Anchored phrase-rule budget exceeded: ${anchoredRegexRuleCount}`);
assert.ok(literalIncludesCount <= 4, `Literal includes() budget exceeded: ${literalIncludesCount}`);

console.log(JSON.stringify({
  status: "PASS",
  classification: "STATIC_ANTI_OVERFITTING_ACCEPTANCE",
  productFileCount: files.length,
  leakedSyntheticCaseCount: leakedSyntheticCases.length,
  leakedConsumedRealCaseCount: leakedConsumedRealCases.length,
  caseLabelLeakCount: caseLabelLeaks.length,
  fixturePathLeakCount: fixturePathLeaks.length,
  legacyFixturePathAllowlistCount: legacyFixturePathAllowlist.size,
  prohibitedExactPhraseLeakCount: prohibitedPhraseLeaks.length,
  exactSentenceBranchLeakCount: exactSentenceBranchLeaks.length,
  expectedMappingLeakCount: expectedMappingLeaks.length,
  anchoredRegexRuleCount,
  literalIncludesCount
}, null, 2));
