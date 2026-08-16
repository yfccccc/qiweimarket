const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const providerModule = loadTypescriptModule(path.join(root, "lib/ai/dify-production-llm-provider.ts"));
const allowedNames = [
  "MARKETCLAW_LLM_PROVIDER",
  "MARKETCLAW_LLM_MODEL",
  "MARKETCLAW_LLM_BASE_URL",
  "MARKETCLAW_LLM_WORKFLOW_ID",
  "MARKETCLAW_LLM_API_KEY",
  "MARKETCLAW_LLM_TIMEOUT_MS"
];

function localEnvironment() {
  const file = path.join(root, ".env");
  if (!fs.existsSync(file)) return {};
  const output = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || !allowedNames.includes(match[1])) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    output[match[1]] = value;
  }
  return output;
}

function outputPath() {
  const item = process.argv.find(value => value.startsWith("--output="));
  return item ? path.resolve(item.slice("--output=".length)) : "";
}

async function main() {
  const local = localEnvironment();
  const environment = { ...local, ...process.env };
  const credentialSource = process.env.MARKETCLAW_LLM_API_KEY?.trim()
    ? "OS_ENV"
    : local.MARKETCLAW_LLM_API_KEY?.trim()
      ? "EXISTING_LOCAL_CONFIG"
      : "NONE";
  const audit = providerModule.auditProductionLLMConfiguration(environment);
  const provider = providerModule.configuredProductionLLMProvider(environment);
  let health;
  if (!audit.credentialPresent) {
    health = {
      status: "credential_blocked",
      safeErrorCode: "CREDENTIAL_MISSING",
      provider: audit.selectedProvider,
      modelId: audit.selectedModel,
      reachable: false,
      credentialAccepted: false,
      modelCallable: false,
      structuredOutputAvailable: false,
      latencyMs: null
    };
  } else if (!provider) {
    health = {
      status: "configuration_blocked",
      safeErrorCode: "PROVIDER_NOT_CONFIGURED",
      provider: audit.selectedProvider,
      modelId: audit.selectedModel,
      reachable: false,
      credentialAccepted: false,
      modelCallable: false,
      structuredOutputAvailable: false,
      latencyMs: null
    };
  } else {
    health = await provider.healthCheck();
  }
  const ready = health.status === "ready";
  const report = {
    status: ready ? "PROVIDER_RUNTIME_READY" : !audit.credentialPresent ? "V3_PROVIDER_INTEGRATION_READY_CREDENTIAL_BLOCKED" : "V3_PROVIDER_RUNTIME_BLOCKED",
    classification: "REAL_PROVIDER_HEALTH_CHECK_NO_FIXTURE_MODEL",
    selectedProvider: audit.selectedProvider,
    selectedModel: audit.selectedModel,
    credentialPresent: audit.credentialPresent,
    credentialSource,
    missingCredentialName: audit.credentialPresent ? null : audit.credentialEnvironmentVariable,
    configurationComplete: audit.configurationComplete,
    missingConfiguration: audit.missingConfiguration,
    providerHealthCheck: health,
    structuredOutputResult: ready ? "PASS" : "NOT_EXECUTED",
    sameProductionRuntimeValidationPossible: ready,
    secretValueEmitted: false
  };
  const destination = outputPath();
  if (destination) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes("--require-ready") && !ready) process.exitCode = 2;
}

main().catch(() => {
  console.error(JSON.stringify({ status: "V3_PROVIDER_HEALTH_CHECK_INTERNAL_ERROR", secretValueEmitted: false }));
  process.exitCode = 1;
});
