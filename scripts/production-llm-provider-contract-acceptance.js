const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const providerModule = loadTypescriptModule(path.join(root, "lib/ai/volcengine-ark-production-llm-provider.ts"));
const bridgeModule = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-production-provider.ts"));

const contractSecret = "contract-only-secret-never-log";
const configuredEnvironment = {
  MARKETCLAW_LLM_PROVIDER: "volcengine-ark",
  MARKETCLAW_LLM_MODEL: "contract-model",
  MARKETCLAW_LLM_BASE_URL: "https://ark.cn-beijing.volces.com/api/v3",
  ARK_API_KEY: contractSecret,
  MARKETCLAW_LLM_TIMEOUT_MS: "100"
};

function envelope(output, text = "contract text") {
  return {
    choices: [{ message: { content: output ? JSON.stringify(output) : text } }],
    usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 }
  };
}

async function main() {
  const absent = providerModule.auditProductionLLMConfiguration({});
  assert.equal(absent.credentialPresent, false);
  assert.ok(absent.missingConfiguration.includes("ARK_API_KEY"));
  assert.equal(providerModule.configuredProductionLLMProvider({}), undefined);

  const requests = [];
  const transport = async (url, init) => {
    requests.push({ url, authorizationPresent: init.headers.Authorization === `Bearer ${contractSecret}`, body: JSON.parse(init.body) });
    const operation = JSON.parse(JSON.parse(init.body).messages[1].content).operation;
    const output = operation === "PROVIDER_HEALTH_CHECK"
      ? { ok: true, schemaVersion: "marketclaw.provider.health.v1", modelId: "contract-model" }
      : { contract: "valid" };
    return { ok: true, status: 200, json: async () => operation === "TEXT_PROBE" ? envelope(null) : envelope(output) };
  };
  const provider = providerModule.configuredProductionLLMProvider(configuredEnvironment, transport);
  assert.ok(provider);
  const capabilities = provider.capabilities();
  assert.equal(capabilities.structuredOutput, true);
  assert.equal(capabilities.toolCalling, false);

  const structured = await provider.invokeStructured({
    operation: "CONTRACT_PROBE",
    schemaName: "contract_probe",
    schemaVersion: "contract.v1",
    jsonSchema: { type: "object", required: ["contract"], properties: { contract: { const: "valid" } } },
    systemContract: ["Contract transport probe only."],
    input: { safe: true },
    temperature: 0,
    maximumOutputTokens: 32
  });
  assert.equal(structured.status, "success");
  assert.deepEqual(structured.output, { contract: "valid" });

  const text = await provider.invokeText({ operation: "TEXT_PROBE", systemContract: ["Text transport probe only."], input: { safe: true }, temperature: 0, maximumOutputTokens: 32 });
  assert.equal(text.status, "success");
  assert.equal(text.output, "contract text");
  const health = await provider.healthCheck();
  assert.equal(health.status, "ready");
  assert.ok(requests.every(item => item.authorizationPresent));
  assert.ok(requests.every(item => item.body.model === "contract-model"));
  assert.ok(requests.every(item => item.body.thinking?.type === "disabled"), "Ark requests must disable default deep thinking for the synchronous V1 runtime");
  assert.ok(requests.every(item => item.url === "https://ark.cn-beijing.volces.com/api/v3/chat/completions"));

  const rejectedProvider = providerModule.configuredProductionLLMProvider(configuredEnvironment, async () => ({ ok: false, status: 401, json: async () => ({}) }));
  const rejected = await rejectedProvider.healthCheck();
  assert.equal(rejected.status, "authentication_failed");
  assert.equal(rejected.safeErrorCode, "PROVIDER_AUTH_FAILED");

  const invalidProvider = providerModule.configuredProductionLLMProvider(configuredEnvironment, async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "not-json" } }] }) }));
  const invalid = await invalidProvider.healthCheck();
  assert.equal(invalid.status, "invalid_response");
  assert.equal(invalid.safeErrorCode, "INVALID_PROVIDER_RESPONSE");

  const bridge = new bridgeModule.ProductionV3ModelProvider(provider);
  const bridged = await bridge.run({
    stage: "HOLISTIC_INTERPRETATION",
    schemaVersion: "marketclaw.reasoning.v3.shadow.1",
    systemContract: ["Generic contract."],
    outputSchema: { type: "object" },
    input: { utterance: "contract probe" },
    temperature: 0,
    maximumOutputTokens: 32
  }, new AbortController().signal);
  assert.equal(bridged.status, "success");

  const serializedSafeEvidence = JSON.stringify({ absent, capabilities, health, rejected, invalid });
  assert.equal(serializedSafeEvidence.includes(contractSecret), false);
  assert.equal(JSON.stringify(requests.map(item => ({ urlPresent: Boolean(item.url), authorizationPresent: item.authorizationPresent }))).includes(contractSecret), false);

  console.log(JSON.stringify({
    status: "PRODUCTION_LLM_PROVIDER_CONTRACT_PASS",
    classification: "MOCK_HTTP_TRANSPORT_CONTRACT_NOT_MODEL_VALIDATION",
    providerNeutralContract: "PASS",
    structuredTransport: "PASS",
    textTransport: "PASS",
    healthContract: "PASS",
    deepThinkingDisabled: true,
      providerAuthFailureClassified: true,
    invalidStructuredOutputClassified: true,
    secretValueEmitted: false,
    realProviderCalled: false
  }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
