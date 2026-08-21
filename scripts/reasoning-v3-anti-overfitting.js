const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const argument = name => process.argv.find(item => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const manifestPath = argument("round7-manifest");
if (!manifestPath) throw new Error("Pass --round7-manifest");

const productFiles = [
  "lib/ai/reasoning-v3-contracts.ts",
  "lib/ai/reasoning-v3-validator.ts",
  "lib/ai/reasoning-v3-runtime.ts",
  "lib/ai/reasoning-v3-shadow.ts",
  "lib/ai/reasoning-v3-json-schemas.ts",
  "lib/ai/production-llm-provider.ts",
  "lib/ai/volcengine-ark-production-llm-provider.ts",
  "lib/ai/reasoning-v3-production-provider.ts"
];
const sources = productFiles.map(file => ({ file, text: fs.readFileSync(path.join(root, file), "utf8") }));
const combined = sources.map(item => item.text).join("\n");
const manifest = JSON.parse(fs.readFileSync(path.resolve(manifestPath), "utf8"));

const exactSentenceMatches = [];
const longFragmentMatches = [];
for (const testCase of manifest.cases) {
  const raw = testCase.verbatimInput.replace(/\s+/g, "");
  if (raw.length >= 8 && combined.replace(/\s+/g, "").includes(raw)) exactSentenceMatches.push(testCase.caseId);
  const fragments = raw.match(/.{16}/g) || [];
  if (fragments.some(fragment => combined.replace(/\s+/g, "").includes(fragment))) longFragmentMatches.push(testCase.caseId);
}

const report = {
  status: "PASS",
  classification: "V3_RUNTIME_ANTI_OVERFITTING",
  scannedFiles: productFiles,
  round7CaseIdMatches: (combined.match(/R7-\d{2}|R7RAW-\d+/g) || []).length,
  exactSentenceMatches,
  longFragmentMatches,
  hardcodedReferenceTerms: (combined.match(/ROUND7_(?:PRE_EXECUTION_REFERENCE|BLIND_GRADING|CANONICAL_MANIFEST)|minimalSafeReference|expectedMeaning|expectedSeverity/g) || []).length,
  caseSpecificBranches: (combined.match(/caseId.{0,20}(?:R7|ROUND7)|(?:R7|ROUND7).{0,20}caseId/g) || []).length,
  referenceAwarePromptPaths: (combined.match(/reference.{0,20}(?:prompt|systemContract)|(?:prompt|systemContract).{0,20}reference/gi) || []).length
};
if (report.round7CaseIdMatches || exactSentenceMatches.length || longFragmentMatches.length || report.hardcodedReferenceTerms || report.caseSpecificBranches || report.referenceAwarePromptPaths) report.status = "FAIL";
console.log(JSON.stringify(report, null, 2));
if (report.status !== "PASS") process.exitCode = 1;
