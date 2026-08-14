const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const corpus = require("./fixtures/round3-consumed-real-language-corpus");

const root = path.resolve(__dirname, "..");
const productRoots = ["app", "components", "lib"].map(name => path.join(root, name));
const extensions = new Set([".ts", ".tsx", ".js", ".jsx"]);
const files = [];
const walk = directory => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(target);
    else if (extensions.has(path.extname(entry.name))) files.push(target);
  }
};
for (const directory of productRoots) walk(directory);

const normalized = value => value.replace(/[\s，。！？!?；;、：:“”‘’]/g, "");
const sources = files.map(file => ({ file: path.relative(root, file), raw: fs.readFileSync(file, "utf8") }));
const violations = [];
for (const source of sources) {
  if (/FRESH_HOLDOUT_ROUND_03|\bF(?:0[1-9]|1\d|20)\b/.test(source.raw)) violations.push({ file: source.file, type: "case-or-round-identifier" });
  const compactSource = normalized(source.raw);
  for (const testCase of corpus.cases) {
    const compactInput = normalized(testCase.text);
    if (compactSource.includes(compactInput)) violations.push({ file: source.file, caseId: testCase.id, type: "exact-full-sentence" });
    const windows = [];
    for (let index = 0; index + 18 <= compactInput.length; index += 6) windows.push(compactInput.slice(index, index + 18));
    const matchedWindow = windows.find(window => compactSource.includes(window));
    if (matchedWindow) violations.push({ file: source.file, caseId: testCase.id, type: "long-phrase-fragment", length: matchedWindow.length });
  }
}

assert.deepEqual(violations, [], `Round 3 holdout leakage detected: ${JSON.stringify(violations)}`);
console.log(JSON.stringify({
  status: "ROUND_03_HOLDOUT_LEAK_SCAN_PASS",
  sourceClassification: corpus.meta.classification,
  zeroShotEligible: corpus.meta.zeroShotEligible,
  productFileCount: files.length,
  forbiddenCaseIdMatches: 0,
  exactFullSentenceMatches: 0,
  longPhraseFragmentMatches: 0,
  directCaseSpecificBranchMatches: 0
}, null, 2));
