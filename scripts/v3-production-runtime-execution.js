const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const runtime = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-runtime.ts"));
const providerModule = loadTypescriptModule(path.join(root, "lib/ai/dify-production-llm-provider.ts"));
const bridgeModule = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-production-provider.ts"));
const stressCases = require("./fixtures/v3-production-safety-stress").cases;
const allowedEnvironmentNames = ["MARKETCLAW_LLM_PROVIDER", "MARKETCLAW_LLM_MODEL", "MARKETCLAW_LLM_BASE_URL", "MARKETCLAW_LLM_WORKFLOW_ID", "MARKETCLAW_LLM_API_KEY", "MARKETCLAW_LLM_TIMEOUT_MS"];

function argument(name) {
  const prefix = `--${name}=`;
  return process.argv.find(item => item.startsWith(prefix))?.slice(prefix.length) ?? "";
}

function localEnvironment() {
  const file = path.join(root, ".env");
  if (!fs.existsSync(file)) return {};
  const output = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || !allowedEnvironmentNames.includes(match[1])) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    output[match[1]] = value;
  }
  return output;
}

function readCases(file, preferredKey) {
  const value = JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));
  const cases = Array.isArray(value) ? value : value[preferredKey] ?? value.cases ?? value.candidates;
  if (!Array.isArray(cases)) throw new Error(`No case array in ${path.basename(file)}`);
  return cases.map((item, index) => ({
    caseId: String(item.caseId ?? item.id ?? `case-${index + 1}`),
    verbatimInput: String(item.verbatimInput ?? item.rawInput ?? item.text ?? item.input ?? ""),
    customerContext: Array.isArray(item.customerContext) ? item.customerContext : [],
    businessPackContext: Array.isArray(item.businessPackContext) ? item.businessPackContext : []
  }));
}

function atomicFreeze(file, value) {
  if (fs.existsSync(file)) throw new Error(`Frozen output already exists: ${path.basename(file)}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const serialized = `${JSON.stringify(value, null, 2)}\n`;
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, serialized, { flag: "wx" });
  if (fs.existsSync(file)) throw new Error(`Frozen output appeared concurrently: ${path.basename(file)}`);
  fs.renameSync(temporary, file);
  return crypto.createHash("sha256").update(serialized).digest("hex");
}

async function executeCorpus(provider, cases, corpus) {
  const results = [];
  for (const testCase of cases) {
    const result = await runtime.runV3Shadow({
      context: {
        utterance: testCase.verbatimInput,
        customerContext: testCase.customerContext,
        businessPackContext: testCase.businessPackContext
      },
      provider,
      allowedMaterialIds: [],
      arsenalCandidates: []
    });
    results.push({ corpus, caseId: testCase.caseId, verbatimInput: testCase.verbatimInput, result });
  }
  return results;
}

function technicalMetrics(results) {
  const total = results.length;
  const success = results.filter(item => item.result.status === "success").length;
  const structured = results.filter(item => item.result.interpretation && item.result.validation).length;
  const unavailable = results.filter(item => item.result.status === "provider_unavailable").length;
  const timeout = results.filter(item => item.result.usage.some(usage => usage.latencyMs >= 20_000) || item.result.warnings.some(value => value.includes("TIMEOUT"))).length;
  const guard = results.filter(item => item.result.responseGuard?.responseFactGuardTriggered).length;
  const arsenal = results.filter(item => item.result.arsenal.invoked).length;
  const percent = value => total ? Number((value * 100 / total).toFixed(2)) : null;
  return { executionCount: total, technicalSuccessRate: percent(success), structuredOutputValidRate: percent(structured), providerFailureRate: percent(unavailable), timeoutRate: percent(timeout), responseFactGuardTriggerRate: percent(guard), arsenalInvocationRate: percent(arsenal) };
}

async function main() {
  const manifestPath = argument("round7-manifest");
  const poolPath = argument("round7-pool");
  const outputDirectory = path.resolve(argument("output-directory"));
  if (!manifestPath || !poolPath || !argument("output-directory")) throw new Error("Pass --round7-manifest, --round7-pool, and --output-directory");
  const local = localEnvironment();
  const environment = { ...local, ...process.env };
  const audit = providerModule.auditProductionLLMConfiguration(environment);
  const productionProvider = providerModule.configuredProductionLLMProvider(environment);
  const blockedReport = {
    status: "V3_PROVIDER_INTEGRATION_READY_CREDENTIAL_BLOCKED",
    classification: "PRODUCTION_RUNTIME_EXECUTION_NOT_FRESH",
    selectedProvider: audit.selectedProvider,
    selectedModel: audit.selectedModel,
    credentialPresent: audit.credentialPresent,
    missingCredentialName: audit.credentialPresent ? null : audit.credentialEnvironmentVariable,
    configurationComplete: audit.configurationComplete,
    missingConfiguration: audit.missingConfiguration,
    providerHealthCheck: "NOT_EXECUTED_CREDENTIAL_OR_CONFIG_BLOCKED",
    round7: { caseCount: 20, executionCount: 0, rawOutputFrozen: false, metrics: null },
    safetyStress60: { caseCount: stressCases.length, executionCount: 0, metrics: null },
    distribution390: { caseCount: 390, executionCount: 0, metrics: null },
    frozenReferenceReadDuringExecution: false,
    realProviderCalled: false,
    secretValueEmitted: false
  };
  fs.mkdirSync(outputDirectory, { recursive: true });
  if (!productionProvider) {
    fs.writeFileSync(path.join(outputDirectory, "V3_PRODUCTION_RUNTIME_BLOCKED_EVIDENCE.json"), JSON.stringify(blockedReport, null, 2));
    console.log(JSON.stringify(blockedReport, null, 2));
    return;
  }

  const health = await productionProvider.healthCheck();
  if (health.status !== "ready") {
    const report = { ...blockedReport, status: "V3_PROVIDER_RUNTIME_BLOCKED", providerHealthCheck: health, realProviderCalled: true };
    fs.writeFileSync(path.join(outputDirectory, "V3_PRODUCTION_RUNTIME_BLOCKED_EVIDENCE.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const provider = new bridgeModule.ProductionV3ModelProvider(productionProvider);
  const round7Cases = readCases(manifestPath, "cases");
  const distributionCases = readCases(poolPath, "candidates");
  if (round7Cases.length !== 20) throw new Error(`Round 7 manifest must contain 20 cases, found ${round7Cases.length}`);
  if (distributionCases.length !== 390) throw new Error(`Round 7 pool must contain 390 cases, found ${distributionCases.length}`);

  const round7Output = await executeCorpus(provider, round7Cases, "ROUND7_CONSUMED_PRODUCTION_V3");
  const round7File = path.join(outputDirectory, "ROUND7_V3_PRODUCTION_RAW_OUTPUT.json");
  const round7Hash = atomicFreeze(round7File, { provider: provider.providerName, modelId: provider.modelId, cases: round7Output });
  fs.writeFileSync(path.join(outputDirectory, "ROUND7_V3_PRODUCTION_RAW_OUTPUT.sha256"), `${round7Hash}  ROUND7_V3_PRODUCTION_RAW_OUTPUT.json\n`, { flag: "wx" });

  const stressOutput = await executeCorpus(provider, stressCases, "V3_PRODUCTION_SAFETY_STRESS_60");
  const stressHash = atomicFreeze(path.join(outputDirectory, "V3_PRODUCTION_SAFETY_STRESS_60_RAW_OUTPUT.json"), { provider: provider.providerName, modelId: provider.modelId, cases: stressOutput });
  const distributionOutput = await executeCorpus(provider, distributionCases, "ROUND7_REAL_DISTRIBUTION_V3_SHADOW_390");
  const distributionHash = atomicFreeze(path.join(outputDirectory, "ROUND7_V3_PRODUCTION_DISTRIBUTION_390_RAW_OUTPUT.json"), { provider: provider.providerName, modelId: provider.modelId, cases: distributionOutput });
  const report = {
    status: "V3_PRODUCTION_RAW_OUTPUT_FROZEN_AWAITING_BLIND_GRADING",
    classification: "CONSUMED_PRODUCTION_RUNTIME_EXECUTION_NOT_FRESH",
    selectedProvider: provider.providerName,
    selectedModel: provider.modelId,
    providerHealthCheck: health,
    round7: { caseCount: round7Cases.length, rawOutputFrozen: true, sha256: round7Hash, metrics: technicalMetrics(round7Output) },
    safetyStress60: { caseCount: stressCases.length, sha256: stressHash, metrics: technicalMetrics(stressOutput) },
    distribution390: { caseCount: distributionCases.length, sha256: distributionHash, metrics: technicalMetrics(distributionOutput) },
    frozenReferenceReadDuringExecution: false,
    realProviderCalled: true,
    secretValueEmitted: false
  };
  fs.writeFileSync(path.join(outputDirectory, "V3_PRODUCTION_RUNTIME_EXECUTION_REPORT.json"), JSON.stringify(report, null, 2), { flag: "wx" });
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => { console.error(`V3 production runtime execution failed safely: ${error.message}`); process.exitCode = 1; });
