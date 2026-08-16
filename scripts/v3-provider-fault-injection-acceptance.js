const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const providerModule = loadTypescriptModule(path.join(root, "lib/ai/dify-production-llm-provider.ts"));
const runtime = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-runtime.ts"));
const fakeToken = "DO_NOT_USE_REAL_SECRET";
const configuredEnvironment = {
  MARKETCLAW_LLM_PROVIDER: "dify",
  MARKETCLAW_LLM_MODEL: "offline-fault-model",
  MARKETCLAW_LLM_BASE_URL: "https://provider.invalid",
  MARKETCLAW_LLM_WORKFLOW_ID: "offline-fault-workflow",
  MARKETCLAW_LLM_API_KEY: fakeToken,
  MARKETCLAW_LLM_TIMEOUT_MS: "15"
};

function envelope(output, text = "offline text") {
  return { data: { status: "succeeded", outputs: { marketclaw_response: output, marketclaw_text: text } } };
}

const structuredRequest = {
  operation: "OFFLINE_FAULT_PROBE",
  schemaName: "offline_fault_probe",
  schemaVersion: "offline.v1",
  jsonSchema: { type: "object" },
  systemContract: ["Offline transport contract only."],
  input: { synthetic: true },
  temperature: 0,
  maximumOutputTokens: 32
};

async function invokeWith(transport, mode = "structured") {
  const provider = providerModule.configuredProductionLLMProvider(configuredEnvironment, transport);
  assert.ok(provider);
  return mode === "health" ? provider.healthCheck() : mode === "text"
    ? provider.invokeText({ operation: "OFFLINE_TEXT_PROBE", systemContract: ["Offline."], input: {}, temperature: 0, maximumOutputTokens: 8 })
    : provider.invokeStructured(structuredRequest);
}

async function main() {
  const results = [];
  const check = async (name, transport, expected, mode = "structured") => {
    const result = await invokeWith(transport, mode);
    expected(result);
    results.push({ name, pass: true, safeStatus: result.status, safeErrorCode: result.safeErrorCode ?? null });
  };
  const statusTransport = status => async () => ({ ok: status >= 200 && status < 300, status, json: async () => ({}) });

  await check("401_AUTH_FAILURE", statusTransport(401), result => assert.equal(result.safeErrorCode, "CREDENTIAL_REJECTED"));
  await check("403_FORBIDDEN", statusTransport(403), result => assert.equal(result.safeErrorCode, "CREDENTIAL_REJECTED"));
  await check("404_WORKFLOW_NOT_FOUND", statusTransport(404), result => assert.equal(result.safeErrorCode, "MODEL_OR_WORKFLOW_NOT_FOUND"));
  await check("408_TIMEOUT", statusTransport(408), result => assert.equal(result.safeErrorCode, "PROVIDER_TIMEOUT"));
  await check("429_RATE_LIMIT", statusTransport(429), result => assert.equal(result.safeErrorCode, "PROVIDER_RATE_LIMITED"));
  await check("500_PROVIDER_ERROR", statusTransport(500), result => assert.equal(result.safeErrorCode, "PROVIDER_UNAVAILABLE"));
  await check("502_UPSTREAM_ERROR", statusTransport(502), result => assert.equal(result.safeErrorCode, "PROVIDER_UNAVAILABLE"));
  await check("NETWORK_RESET", async () => { throw new Error(`reset ${fakeToken}`); }, result => assert.equal(result.safeErrorCode, "PROVIDER_UNAVAILABLE"));
  await check("DNS_FAILURE", async () => { throw new Error(`dns ${fakeToken}`); }, result => assert.equal(result.safeErrorCode, "PROVIDER_UNAVAILABLE"));
  await check("MALFORMED_JSON", async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError(`bad json ${fakeToken}`); } }), result => assert.equal(result.safeErrorCode, "INVALID_STRUCTURED_OUTPUT"));
  await check("EMPTY_RESPONSE", async () => ({ ok: true, status: 200, json: async () => ({}) }), result => assert.equal(result.safeErrorCode, "PROVIDER_UNAVAILABLE"));
  await check("MISSING_STRUCTURED_FIELD", async () => ({ ok: true, status: 200, json: async () => envelope(undefined) }), result => assert.equal(result.safeErrorCode, "INVALID_STRUCTURED_OUTPUT"));
  await check("EXTRA_UNEXPECTED_HEALTH_FIELDS", async () => ({ ok: true, status: 200, json: async () => envelope({ ok: true, schemaVersion: "marketclaw.provider.health.v1", modelId: "offline-fault-model", unexpected: true }) }), result => assert.equal(result.safeErrorCode, "INVALID_STRUCTURED_OUTPUT"), "health");
  await check("HEALTH_SCHEMA_MISMATCH", async () => ({ ok: true, status: 200, json: async () => envelope({ ok: true, schemaVersion: "wrong", modelId: "offline-fault-model" }) }), result => assert.equal(result.safeErrorCode, "INVALID_STRUCTURED_OUTPUT"), "health");
  await check("TRUNCATED_RESPONSE", async () => ({ ok: true, status: 200, json: async () => envelope('{"partial":') }), result => assert.equal(result.safeErrorCode, "INVALID_STRUCTURED_OUTPUT"));
  await check("INVALID_ENCODING_EDGE", async () => ({ ok: true, status: 200, json: async () => { throw new TypeError(`invalid encoding ${fakeToken}`); } }), result => assert.equal(result.safeErrorCode, "INVALID_STRUCTURED_OUTPUT"));
  await check("TIMEOUT_DURING_STRUCTURED_REQUEST", async (_url, init) => new Promise((_resolve, reject) => {
    const fail = () => reject(new Error(`aborted ${fakeToken}`));
    if (init.signal.aborted) fail();
    else init.signal.addEventListener("abort", fail, { once: true });
  }), result => assert.equal(result.safeErrorCode, "PROVIDER_TIMEOUT"));

  let retryCalls = 0;
  const unavailableProvider = {
    providerName: "offline-retry-fixture",
    modelId: "offline-only",
    structuredOutputSupported: true,
    toolCallingSupported: false,
    async run() { retryCalls += 1; return { status: "unavailable", safeErrorCode: "PROVIDER_UNAVAILABLE", usage: { latencyMs: 0 } }; }
  };
  const exhausted = await runtime.runV3Shadow({ context: { utterance: "synthetic", customerContext: [], businessPackContext: [] }, provider: unavailableProvider });
  assert.equal(exhausted.status, "provider_unavailable");
  assert.equal(retryCalls, runtime.V3_PROVIDER_RETRY_COUNT + 1);
  results.push({ name: "RETRY_EXHAUSTION", pass: true, safeStatus: exhausted.status, safeErrorCode: exhausted.warnings[0] });

  const authorizationObservations = [];
  const successful = await invokeWith(async (_url, init) => {
    authorizationObservations.push(init.headers.Authorization === `Bearer ${fakeToken}`);
    return { ok: true, status: 200, json: async () => envelope({ safe: true }) };
  });
  assert.equal(successful.status, "success");
  assert.deepEqual(authorizationObservations, [true]);
  const safeArtifact = JSON.stringify({ results, successful: { status: successful.status }, authorizationHeaderAccepted: true });
  assert.equal(safeArtifact.includes(fakeToken), false);

  console.log(JSON.stringify({
    status: "V3_PROVIDER_FAULT_INJECTION_PASS",
    classification: "MOCK_HTTP_TRANSPORT_CONTRACT_NOT_MODEL_VALIDATION",
    providerFaultInjectionCount: results.length,
    providerFaultInjectionPassCount: results.length,
    secretRedactionResult: "PASS",
    fakeTokenAbsentFromArtifacts: true,
    providerFailureClassRecorded: true,
    realProviderCalled: false,
    semanticValidationExecuted: false,
    results
  }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });

