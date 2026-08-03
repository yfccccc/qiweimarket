const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const adapterPath = path.join(root, "lib", "ai", "dify-adapter.ts");
const battleStorePath = path.join(root, "lib", "battle-store.ts");
const adapterSource = fs.readFileSync(adapterPath, "utf8");
const battleStoreSource = fs.readFileSync(battleStorePath, "utf8");

function loadTypeScriptModule(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    }
  }).outputText;
  const mod = new Module(filePath, module);
  mod.filename = filePath;
  mod.paths = Module._nodeModulePaths(path.dirname(filePath));
  mod._compile(output, filePath);
  return mod.exports;
}

const adapter = loadTypeScriptModule(adapterPath);

process.on("unhandledRejection", reason => {
  throw reason;
});

const allowedDatasetIds = ["dataset-cnas"];
const allowedMaterialExternalIds = ["mat-001", "mat-002"];

function validRequest(overrides = {}) {
  return {
    traceId: "trace-phase4",
    enterpriseId: "enterprise-test",
    businessPackId: "bp-test",
    operatorId: "operator-test",
    task: "advisor_analysis",
    locale: "zh-CN",
    allowedDatasetIds,
    conversationSummary: "redacted fake summary",
    recentMessagesRedacted: [{ role: "customer", content: "redacted fake message" }],
    customerSnapshotRedacted: { stage: "new", need: "fake need", blockers: ["fake blocker"] },
    customerId: "lead-test",
    outputSchemaVersion: adapter.DIFY_OUTPUT_SCHEMA_VERSION,
    ...overrides
  };
}

function localAnalysis() {
  return {
    stage: "new",
    intent: "local-intent",
    summary: "local-summary",
    risk: "local-risk",
    opportunity: "local-opportunity",
    nextAction: "local-next-action",
    reply: "local-reply",
    arsenalRecommendations: ["mat-001"]
  };
}

function customer() {
  return {
    id: "lead-001",
    name: "Demo Customer",
    contact: "Demo",
    enterprise: "MarketClaw Local",
    stage: "new",
    coreNeed: "CNAS process",
    obstacle: "unclear timeline",
    stakeholderRead: "owner evaluating",
    lastCommunication: "customer asked for process",
    risk: "timeline risk",
    opportunity: "qualification",
    nextAction: "send checklist",
    nextFollowUpAt: "2026-08-04T00:00:00.000Z"
  };
}

function entrypointInput(config) {
  return {
    traceId: "trace-phase4",
    enterpriseId: "enterprise-test",
    businessPackId: "bp-test",
    operatorId: "operator-test",
    customer: customer(),
    communication: "customer asks for CNAS process",
    allowedDatasetIds,
    allowedMaterialExternalIds,
    localAnalysis: localAnalysis(),
    config
  };
}

function context(overrides = {}) {
  return {
    requestId: "request-phase4",
    traceId: "trace-phase4",
    tenantReference: "tenant-test",
    timeoutMs: 50,
    configurationVersion: "phase4-test",
    allowedDatasetIds,
    allowedMaterialExternalIds,
    ...overrides
  };
}

async function execute(runner, request = validRequest(), ctx = context()) {
  return adapter.executeProviderRunner(runner, request, ctx);
}

function assertSafeTelemetry(result) {
  const serialized = JSON.stringify(result.telemetry);
  assert.equal(serialized.includes("API Key"), false, "telemetry must not include API Key label");
  assert.equal(serialized.includes("Endpoint"), false, "telemetry must not include Endpoint label");
  assert.equal(serialized.includes("redacted fake message"), false, "telemetry must not include message content");
  assert.equal(serialized.includes("dataset-cnas"), false, "telemetry must not include full dataset allowlist");
  assert.equal(serialized.includes("mat-001"), false, "telemetry must not include full material allowlist");
  assert.equal(serialized.includes("rawResponse"), false, "telemetry must not include provider raw response");
  assert.equal(serialized.includes("sensitive detail"), false, "telemetry must not include thrown error message");
  assert.equal(typeof result.telemetry.latencyMs, "number", "telemetry must record latency");
  assert.equal(typeof result.telemetry.fallbackUsed, "boolean", "telemetry must record fallbackUsed");
}

(async () => {
  assert.equal(adapter.DIFY_ADAPTER_ENABLED, false, "Dify adapter remains disabled by default");
  assert.equal(adapter.disabledProviderRunner.runnerKind, "disabled", "default runner is disabled");

  const disabled = await execute(adapter.disabledProviderRunner);
  assert.equal(disabled.status, "disabled", "DisabledProviderRunner returns disabled status");
  assert.equal(disabled.safeErrorCode, "PROVIDER_DISABLED", "disabled result uses safe error code");
  assert.equal(disabled.fallbackEligible, true, "disabled result is fallback eligible");
  assertSafeTelemetry(disabled);

  const defaultEntrypoint = await adapter.runDifyAdvisorEntrypoint(entrypointInput());
  assert.deepEqual(defaultEntrypoint.analysis, localAnalysis(), "default Dify path preserves local analysis");
  assert.equal(defaultEntrypoint.adapterStatus, "disabled", "default entrypoint status remains disabled");
  assert.equal(defaultEntrypoint.fallbackUsed, true, "default entrypoint uses fallback");

  const enabledWithoutProvider = await adapter.runDifyAdvisorEntrypoint(entrypointInput({ enabled: true }));
  assert.equal(enabledWithoutProvider.adapterStatus, "provider_unavailable", "enabled without provider remains unavailable fallback");
  assert.deepEqual(enabledWithoutProvider.analysis, localAnalysis(), "enabled without provider preserves local analysis");

  const fakeSuccess = await execute(new adapter.FakeProviderRunner());
  assert.equal(fakeSuccess.status, "success", "Fake success passes provider normalization");
  assert.equal(fakeSuccess.response.status, "success", "Fake success exposes MarketClaw response only");
  assert.deepEqual(fakeSuccess.referencedDatasetIds, ["dataset-cnas"], "authorized dataset is recorded after validation");
  assert.deepEqual(fakeSuccess.referencedMaterialExternalIds, ["mat-001"], "authorized material is recorded after validation");
  assert.equal(fakeSuccess.telemetry.validationPassed, true, "success telemetry records validation pass");
  assertSafeTelemetry(fakeSuccess);

  const fakeEntrypoint = await adapter.runDifyAdvisorEntrypoint(entrypointInput({ providerRunner: new adapter.FakeProviderRunner(), providerTimeoutMs: 50 }));
  assert.equal(fakeEntrypoint.adapterStatus, "success", "Fake runner can be injected explicitly");
  assert.equal(fakeEntrypoint.adapterResponseAccepted, true, "Fake runner response can be accepted after validation");
  assert.deepEqual(fakeEntrypoint.analysis, localAnalysis(), "Provider success still does not override local analysis in Phase 4");

  const unknownDataset = await execute(new adapter.FakeProviderRunner({ scenario: "unknown_dataset" }));
  assert.equal(unknownDataset.status, "scope_violation", "unknown dataset is rejected");
  assert.equal(unknownDataset.fallbackEligible, true, "unknown dataset enters fallback");

  const unknownMaterial = await execute(new adapter.FakeProviderRunner({ scenario: "unknown_material" }));
  assert.equal(unknownMaterial.status, "scope_violation", "unknown material is rejected");

  const emptyMaterialAllowlist = await execute(new adapter.FakeProviderRunner({ scenario: "empty_material_allowlist" }), validRequest(), context({ allowedMaterialExternalIds: [] }));
  assert.equal(emptyMaterialAllowlist.status, "scope_violation", "empty material allowlist fails closed when provider returns material");

  const blankMaterial = await execute(new adapter.FakeProviderRunner({ scenario: "blank_material_id" }));
  assert.equal(blankMaterial.status, "scope_violation", "blank material id is rejected");

  const invalidMaterialType = await execute(new adapter.FakeProviderRunner({ scenario: "invalid_material_type" }));
  assert.equal(invalidMaterialType.status, "scope_violation", "non-string material id is rejected");

  const mixedMaterialIds = await execute(new adapter.FakeProviderRunner({ scenario: "mixed_material_ids" }));
  assert.equal(mixedMaterialIds.status, "scope_violation", "mixed valid and invalid material ids reject entire response");

  const timeout = await execute(new adapter.FakeProviderRunner({ scenario: "timeout" }), validRequest(), context({ timeoutMs: 5 }));
  assert.equal(timeout.status, "timeout", "delayed provider result triggers timeout");
  assert.equal(timeout.safeErrorCode, "PROVIDER_TIMEOUT", "timeout uses timeout safe code");
  assert.equal(timeout.fallbackEligible, true, "timeout enters fallback");
  await new Promise(resolve => setTimeout(resolve, 40));

  const preAbort = new AbortController();
  preAbort.abort();
  const preCancelled = await execute(new adapter.FakeProviderRunner(), validRequest(), context({ signal: preAbort.signal }));
  assert.equal(preCancelled.status, "cancelled", "pre-aborted signal is detected");
  assert.equal(preCancelled.safeErrorCode, "PROVIDER_CANCELLED", "cancelled uses cancel safe code");

  const midAbort = new AbortController();
  const midCancelPromise = execute(new adapter.FakeProviderRunner({ scenario: "delayed_success", delayMs: 40 }), validRequest(), context({ signal: midAbort.signal, timeoutMs: 100 }));
  setTimeout(() => midAbort.abort(), 5);
  const midCancelled = await midCancelPromise;
  assert.equal(midCancelled.status, "cancelled", "in-flight abort is detected before delayed success");
  assert.equal(midCancelled.safeErrorCode, "PROVIDER_CANCELLED", "cancel differs from timeout");

  const thrown = await execute(new adapter.FakeProviderRunner({ scenario: "throw" }));
  assert.equal(thrown.status, "internal_error", "thrown provider error maps to internal_error");
  assert.equal(thrown.warnings.join(" ").includes("sensitive detail"), false, "thrown error details do not leak");
  assertSafeTelemetry(thrown);

  const unavailable = await execute(new adapter.FakeProviderRunner({ scenario: "unavailable" }));
  assert.equal(unavailable.status, "unavailable", "unavailable maps safely");
  const rateLimited = await execute(new adapter.FakeProviderRunner({ scenario: "rate_limited" }));
  assert.equal(rateLimited.status, "rate_limited", "rate limited maps safely");
  const configurationError = await execute(new adapter.FakeProviderRunner({ scenario: "configuration_error" }));
  assert.equal(configurationError.status, "configuration_error", "configuration error maps safely");
  const invalidResponse = await execute(new adapter.FakeProviderRunner({ scenario: "invalid_response" }));
  assert.equal(invalidResponse.status, "invalid_response", "invalid response maps safely");

  const networkPattern = new RegExp(`${"fe"}${"tch"}\\s*\\(|XMLHttpRequest|axios|https\\.request|http\\.request`);
  assert.equal(networkPattern.test(adapterSource), false, "adapter must not contain network implementation");
  assert.equal(/DIFY_API_KEY|NEXT_PUBLIC_.*DIFY|api\.dify\.ai|Authorization:\s*Bearer|Bearer\s+\{/.test(adapterSource), false, "adapter must not contain real Dify key or endpoint");
  assert.equal(/from\s+["']@\/lib\/prisma["']|from\s+["']\.\.\/prisma["']|prisma\./.test(adapterSource), false, "ProviderRunner boundary must not access Prisma");
  assert.equal(battleStoreSource.includes("runDifyAdvisorEntrypoint"), true, "battle-store entrypoint remains wired");

  for (const directory of ["app", "components"]) {
    const full = path.join(root, directory);
    if (!fs.existsSync(full)) continue;
    const files = [];
    const walk = dir => {
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const child = path.join(dir, item.name);
        if (item.isDirectory()) walk(child);
        if (item.isFile() && /\.(tsx?|jsx?)$/.test(item.name)) files.push(child);
      }
    };
    walk(full);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      assert.equal(source.includes("ProviderRunner"), false, `front-end file must not import ProviderRunner: ${path.relative(root, file)}`);
    }
  }

  console.log("difyAdapterPhase4=PASS");
})();
