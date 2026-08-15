const fs = require("node:fs");
const path = require("node:path");

const manifestArg = process.argv.find(item => item.startsWith("--manifest="))?.slice("--manifest=".length);
if (!manifestArg) throw new Error("Pass --manifest=<consumed holdout manifest>");
const manifest = JSON.parse(fs.readFileSync(path.resolve(manifestArg), "utf8"));
const cases = Array.isArray(manifest) ? manifest : manifest.cases;
const root = path.resolve(__dirname, "..");
const productRoots = ["app", "components", "lib"];
const extensions = new Set([".ts", ".tsx", ".js", ".jsx"]);

function filesUnder(relativeRoot) {
  const output = [];
  const walk = current => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) walk(absolute);
      else if (extensions.has(path.extname(entry.name))) output.push(absolute);
    }
  };
  walk(path.join(root, relativeRoot));
  return output;
}

const sources = productRoots.flatMap(filesUnder).map(file => ({
  file: path.relative(root, file).replaceAll("\\", "/"),
  text: fs.readFileSync(file, "utf8")
}));
const normalize = text => text.replace(/[\s，。！？!?；;、“”‘’]/g, "");
const fullSentences = cases.map(item => normalize(item.verbatimInput || item.input || item.text || "")).filter(item => item.length >= 8);
const longFragments = [...new Set(fullSentences.flatMap(sentence => {
  if (sentence.length < 16) return [sentence];
  const pieces = [];
  for (let index = 0; index <= sentence.length - 16; index += 8) pieces.push(sentence.slice(index, index + 16));
  return pieces;
}))];
const escapedCaseIds = cases.map(item => item.caseId || item.id).filter(Boolean)
  .map(value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const caseIdPattern = escapedCaseIds.length ? new RegExp(`\\b(?:${escapedCaseIds.join("|")})\\b`, "g") : /$a/;
const caseIdLinePattern = escapedCaseIds.length ? new RegExp(`\\b(?:${escapedCaseIds.join("|")})\\b`) : /$a/;
const forbiddenCaseIdMatches = [];
const exactFullSentenceMatches = [];
const longPhraseFragmentMatches = [];
const directCaseSpecificBranchMatches = [];
for (const source of sources) {
  const normalizedSource = normalize(source.text);
  for (const match of source.text.match(caseIdPattern) || []) forbiddenCaseIdMatches.push({ file: source.file, match });
  for (const sentence of fullSentences) if (normalizedSource.includes(sentence)) exactFullSentenceMatches.push({ file: source.file, sentenceLength: sentence.length });
  for (const fragment of longFragments) if (normalizedSource.includes(fragment)) longPhraseFragmentMatches.push({ file: source.file, fragmentLength: fragment.length });
  source.text.split(/\r?\n/).forEach((line, index) => {
    if (/\b(?:if|else if|switch|case)\b/.test(line) && (caseIdLinePattern.test(line) || longFragments.some(fragment => normalize(line).includes(fragment)))) {
      directCaseSpecificBranchMatches.push({ file: source.file, line: index + 1 });
    }
  });
}

const suspiciousTokens = [...new Set(cases.flatMap(item => (item.verbatimInput || item.input || item.text || "").match(/\d{5,}|[A-Za-z]{4,}/g) || []))];
const suspiciousLiteralMatches = sources.flatMap(source => suspiciousTokens
  .filter(token => source.text.includes(token))
  .map(token => ({ file: source.file, token })));
const report = {
  status: "ANTI_OVERFITTING_SCAN",
  manifestCaseCount: cases.length,
  scannedProductFileCount: sources.length,
  forbiddenCaseIdMatches,
  exactFullSentenceMatches,
  longPhraseFragmentMatches,
  directCaseSpecificBranchMatches,
  suspiciousLiteralMatches,
  counts: {
    forbiddenCaseIdMatches: forbiddenCaseIdMatches.length,
    exactFullSentenceMatches: exactFullSentenceMatches.length,
    longPhraseFragmentMatches: longPhraseFragmentMatches.length,
    directCaseSpecificBranchMatches: directCaseSpecificBranchMatches.length,
    suspiciousLiteralMatches: suspiciousLiteralMatches.length
  },
  result: [forbiddenCaseIdMatches, exactFullSentenceMatches, longPhraseFragmentMatches, directCaseSpecificBranchMatches, suspiciousLiteralMatches].every(items => items.length === 0) ? "PASS" : "FAIL"
};
console.log(JSON.stringify(report, null, 2));
if (report.result !== "PASS") throw new Error("Anti-overfitting scan failed");
