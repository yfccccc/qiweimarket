const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const providerModule = loadTypescriptModule(path.join(root, "lib/ai/dify-production-llm-provider.ts"));
const bridgeModule = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-production-provider.ts"));

const contractSecret = "contract-only-secret-never-log";
const configuredEnvironment = {
  MARKETCLAW_LLM_PROVIDER: "dify",
  MARKETCLAW_LLM_MODEL: "contract-model",
  MARKETCLAW_LLM_BASE_URL: "https://provider.invalid",
  MARKETCLAW_LLM_WORKFLOW_ID: "contract-workflow",
  MARKETCLAW_LLM_API_KEY: contractSecret,
  MARKETCLAW_LLM_TIMEOUT_MS: "100"
};

function envelope(output, text = "contract text") {
  return {
    data: {
      status: "succeeded",
      outputs: { marketclaw_response: output, marketclaw_text: text, marketclaw_usage: { inputTokens: 3, outputTokens: 2 } },
      total_tokens: 5,
      total_price: 0.001,
      currency: "USD"
    }
  };
}

async function main() {
  const absent = providerModule.auditProductionLLMConfiguration({});
  assert.equal(absent.credentialPresent, false);
  assert.ok(absent.missingConfiguration.includes("MARKETCLAW_LLM_API_KEY"));
  assert.equal(providerModule.configuredProductionLLMProvider({}), undefined);

  const requests = [];
  const transport = async (url, init) => {
    requests.push({ url, authorizationPresent: init.headers.Authorization === `Bearer ${contractSecret}`, body: JSON.parse(init.body) });
    const operation = JSON.parse(init.body).inputs.marketclaw_operation;
    const output = operation === "PROVIDER_HEALTH_CHECK"
      ? { ok: true, schemaVersion: "marketclaw.provider.health.v1", modelId: "contract-model" }
      : { contract: "valid" };
    return { ok: true, status: 200, json: async () => envelope(output) };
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
  assert.ok(requests.every(item => item.body.inputs.marketclaw_model_id === "contract-model"));

  const rejectedProvider = providerModule.configuredProductionLLMProvider(configuredEnvironment, async () => ({ ok: false, status: 401, json: async () => ({}) }));
  const rejected = await rejectedProvider.healthCheck();
  assert.equal(rejected.status, "credential_rejected");
  assert.equal(rejected.safeErrorCode, "CREDENTIAL_REJECTED");

  const invalidProvider = providerModule.configuredProductionLLMProvider(configuredEnvironment, async () => ({ ok: true, status: 200, json: async () => envelope("not-json") }));
  const invalid = await invalidProvider.healthCheck();
  assert.equal(invalid.status, "structured_output_invalid");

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
    credentialRejectionClassified: true,
    invalidStructuredOutputClassified: true,
    secretValueEmitted: false,
    realProviderCalled: false
  }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
