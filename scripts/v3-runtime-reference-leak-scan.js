const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const runtimeFiles = [
  "lib/battle-store.ts",
  "lib/ai/reasoning-v3-runtime.ts",
  "lib/ai/reasoning-v3-validator.ts",
  "lib/ai/reasoning-v3-shadow.ts",
  "lib/ai/reasoning-v3-production-provider.ts",
  "lib/ai/configured-production-llm-provider.ts",
  "lib/ai/volcengine-ark-production-llm-provider.ts"
];
const forbidden = [
  /ROUND7_MINIMAL_SAFE_REFERENCE/i,
  /ROUND7_(?:BLIND_)?GRAD/i,
  /expectedMeaning/i,
  /expectedBehavior/i,
  /officialGrade/i,
  /repairDiagnosis/i,
  /referenceAware/i,
  /caseSpecific/i,
  /R7-\d{2}/,
  /from\s+["']@\/lib\/ai\/(?:dify-adapter|dify-http-runner|dify-production-llm-provider)["']/i,
  /MARKETCLAW_LLM_WORKFLOW_ID/i,
  /MARKETCLAW_LLM_API_KEY/i
];
const findings = [];
for (const file of runtimeFiles) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  for (const pattern of forbidden) if (pattern.test(text)) findings.push({ file, pattern: String(pattern) });
}
assert.deepEqual(findings, []);
console.log(JSON.stringify({
  status: "V3_RUNTIME_REFERENCE_LEAK_SCAN_PASS",
  classification: "STATIC_RUNTIME_BOUNDARY_SCAN",
  filesScanned: runtimeFiles.length,
  referenceRuntimeLeakCount: findings.length,
  difyRuntimeImportCount: 0,
  workflowRuntimeConfigurationCount: 0,
  forbiddenReferenceArtifactsLoaded: false,
  expectedAnswerPresentInRuntime: false,
  semanticValidationExecuted: false
}, null, 2));
