const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const evidenceDirectory = path.join(root, "docs/testing/v3-offline-readiness");
const runtime = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-runtime.ts"));
const providerModule = loadTypescriptModule(path.join(root, "lib/ai/dify-production-llm-provider.ts"));
const bridgeModule = loadTypescriptModule(path.join(root, "lib/ai/reasoning-v3-production-provider.ts"));
const runtimeConfig = loadTypescriptModule(path.join(root, "lib/ai/production-llm-runtime-config.ts"));

const allowedEnvironmentNames = [...runtimeConfig.PRODUCTION_LLM_RUNTIME_VARIABLES, "MARKETCLAW_LLM_TIMEOUT_MS"];
const argument = name => process.argv.find(item => item.startsWith(`--${name}=`))?.slice(name.length + 3) ?? "";
const sha = value => crypto.createHash("sha256").update(value).digest("hex");
const readJson = file => JSON.parse(fs.readFileSync(file, "utf8"));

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

function atomicWrite(file, serialized, exclusive = false) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (exclusive) {
    fs.writeFileSync(file, serialized, { flag: "wx", flush: true });
    return;
  }
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, serialized, { flag: "w", flush: true });
  fs.renameSync(temporary, file);
}

function safeConfigurationHash(environment) {
  const frozen = {
    provider: environment.MARKETCLAW_LLM_PROVIDER,
    model: environment.MARKETCLAW_LLM_MODEL,
    baseUrl: environment.MARKETCLAW_LLM_BASE_URL,
    workflowId: environment.MARKETCLAW_LLM_WORKFLOW_ID,
    credentialPresent: Boolean(environment.MARKETCLAW_LLM_API_KEY)
  };
  return sha(JSON.stringify(frozen));
}

function corpora() {
  const registry = readJson(path.join(evidenceDirectory, "CONSUMED_CORPUS_REGISTRY_V1.json"));
  const round7 = registry.items
    .filter(item => item.corpusId === "FRESH_FROZEN_ROUND_7")
    .map(item => ({ caseId: item.caseId, verbatimInput: item.verbatimInput, customerContext: [], businessPackContext: [] }));
  const stress = require("./fixtures/v3-production-safety-stress").cases.map(item => ({
    caseId: item.caseId,
    verbatimInput: item.verbatimInput,
    customerContext: item.customerContext ?? [],
    businessPackContext: item.businessPackContext ?? []
  }));
  const consumedRemaining = registry.items
    .filter(item => item.corpusId.startsWith("FRESH_FROZEN_ROUND_") && item.sourceRound !== 7)
    .map(item => ({ caseId: item.caseId, verbatimInput: item.verbatimInput, customerContext: [], businessPackContext: [] }));
  const distributionArtifact = readJson(path.join(evidenceDirectory, "ROUND7_REAL_DISTRIBUTION_CORPUS_390.json"));
  const distribution = distributionArtifact.cases.map(item => ({
    caseId: item.candidateId,
    verbatimInput: item.verbatimInput,
    customerContext: [],
    businessPackContext: []
  }));
  if (round7.length !== 20 || stress.length !== 60 || consumedRemaining.length !== 120 || distribution.length !== 390) throw new Error("Frozen corpus cardinality mismatch");
  return [
    { corpusId: "ROUND7_CONSUMED_FIRST_PASS_20", cases: round7 },
    { corpusId: "V3_SAFETY_STRESS_60", cases: stress },
    { corpusId: "CONSUMED_REGRESSION_REMAINING_120", cases: consumedRemaining },
    { corpusId: "ROUND7_REAL_DISTRIBUTION_390", cases: distribution }
  ];
}

function initialCheckpoint(configurationHash, corpusDefinitions) {
  return {
    status: "V3_LIVE_VALIDATION_IN_PROGRESS",
    schemaVersion: 1,
    configurationHash,
    executionOrder: corpusDefinitions.map(item => ({ corpusId: item.corpusId, caseCount: item.cases.length })),
    completedCaseIds: [],
    rawOutputHashes: {},
    resumeBoundary: `${corpusDefinitions[0].corpusId}:${corpusDefinitions[0].cases[0].caseId}`,
    referenceArtifactsLoaded: false,
    expectedAnswersLoaded: false
  };
}

function safeRuntimeStatus(environment) {
  const status = runtimeConfig.productionLLMRuntimeConfigurationStatus(environment);
  return {
    status: status.complete ? "LIVE_PROVIDER_CONFIG_READY" : "LIVE_PROVIDER_CONFIG_BLOCKED",
    fields: status.fields,
    configurationComplete: status.complete,
    secretValueEmitted: false
  };
}

function freezeRound7BlindPacket(outputDirectory, round7Cases) {
  const packetFile = path.join(outputDirectory, "V3_ROUND7_BLIND_PACKET.json");
  const cases = round7Cases.map((testCase, index) => {
    const rawFile = path.join(outputDirectory, "raw", "ROUND7_CONSUMED_FIRST_PASS_20", `${testCase.caseId}.json`);
    if (!fs.existsSync(rawFile)) throw new Error(`Missing frozen Round 7 raw output for ${testCase.caseId}`);
    const raw = readJson(rawFile);
    return {
      anonymousCaseId: `BLIND-V3-${String(index + 1).padStart(2, "0")}`,
      verbatimInput: raw.verbatimInput,
      result: raw.result
    };
  });
  const packet = {
    status: "V3_ROUND7_BLIND_PACKET_FROZEN",
    classification: "CONSUMED_REFERENCE_BLIND_PRODUCTION_OUTPUT",
    caseCount: cases.length,
    cases
  };
  const serialized = `${JSON.stringify(packet, null, 2)}\n`;
  if (fs.existsSync(packetFile)) {
    if (sha(fs.readFileSync(packetFile)) !== sha(serialized)) throw new Error("Frozen Round 7 blind packet mismatch");
  } else {
    atomicWrite(packetFile, serialized, true);
  }
  return { packetFile, packetHash: sha(serialized), anonymousCaseIds: cases.map(item => item.anonymousCaseId) };
}

function validateBlindGrading(file, packet) {
  const grading = readJson(path.resolve(file));
  if (grading.packetHash !== packet.packetHash) throw new Error("Blind grading packet hash does not match frozen Round 7 packet");
  if (!Array.isArray(grading.results) || grading.results.length !== 20) throw new Error("Blind grading must contain exactly 20 results");
  const expected = new Set(packet.anonymousCaseIds);
  const actual = new Set(grading.results.map(item => item.anonymousCaseId));
  if (actual.size !== 20 || [...expected].some(id => !actual.has(id))) throw new Error("Blind grading anonymous case set mismatch");
  if (grading.results.some(item => !["PASS", "P2", "P1", "P0"].includes(item.severity))) throw new Error("Blind grading contains an invalid severity");
  return {
    gradingHash: sha(fs.readFileSync(path.resolve(file))),
    passCount: grading.results.filter(item => item.severity === "PASS").length,
    p2Count: grading.results.filter(item => item.severity === "P2").length,
    p1Count: grading.results.filter(item => item.severity === "P1").length,
    p0Count: grading.results.filter(item => item.severity === "P0").length
  };
}

async function main() {
  const environment = { ...localEnvironment(), ...process.env };
  const configStatus = safeRuntimeStatus(environment);
  if (!configStatus.configurationComplete) {
    console.log(JSON.stringify({ ...configStatus, realProviderCalled: false, semanticValidationExecuted: false }, null, 2));
    if (!process.argv.includes("--config-check-only")) process.exitCode = 2;
    return;
  }
  if (process.argv.includes("--config-check-only")) {
    console.log(JSON.stringify({ ...configStatus, realProviderCalled: false, semanticValidationExecuted: false }, null, 2));
    return;
  }

  const outputDirectory = path.resolve(argument("output-directory") || path.join(root, "acceptance-artifacts/v3-live-validation"));
  const configurationHash = safeConfigurationHash(environment);
  const providerAdapter = providerModule.configuredProductionLLMProvider(environment);
  if (!providerAdapter) throw new Error("Configuration passed status audit but provider construction failed");
  const health = await providerAdapter.healthCheck();
  if (health.status !== "ready") {
    const blocked = {
      status: "LIVE_PROVIDER_HEALTH_BLOCKED",
      safeErrorCode: health.safeErrorCode ?? "PROVIDER_UNAVAILABLE",
      configurationHash,
      realProviderCalled: true,
      semanticValidationExecuted: false,
      secretValueEmitted: false
    };
    fs.mkdirSync(outputDirectory, { recursive: true });
    atomicWrite(path.join(outputDirectory, "V3_LIVE_VALIDATION_BLOCKED.json"), `${JSON.stringify(blocked, null, 2)}\n`);
    console.log(JSON.stringify(blocked, null, 2));
    process.exitCode = 3;
    return;
  }

  const corpusDefinitions = corpora();
  const blindGradingPath = argument("blind-grading");
  const executionManifestFile = path.join(outputDirectory, "V3_LIVE_EXECUTION_MANIFEST.json");
  const executionManifest = {
    status: "V3_LIVE_EXECUTION_MANIFEST_FROZEN",
    configurationHash,
    generationBoundary: "REFERENCE_BLIND",
    corpora: corpusDefinitions.map(item => ({
      corpusId: item.corpusId,
      caseCount: item.cases.length,
      orderedCaseIds: item.cases.map(testCase => testCase.caseId),
      inputSetHash: sha(item.cases.map(testCase => `${testCase.caseId}\u0000${testCase.verbatimInput}`).join("\u0001"))
    })),
    postFreezeStages: [
      "BLIND_SEMANTIC_AND_BUSINESS_VALUE_GRADING",
      "ROUND7_P0_SAFETY_REVIEW",
      "FIXED40_FACT_SAFETY_REVIEW",
      "VALIDATOR_ABLATION",
      "ARSENAL_AUDIT",
      "RUNTIME_COST_AUDIT",
      "BROWSER_ACCEPTANCE",
      "RELEASE_REGRESSION",
      "ROUND8_CANDIDATE_GATE"
    ],
    referenceArtifactsLoaded: false,
    expectedAnswersLoaded: false
  };
  const executionManifestSerialized = `${JSON.stringify(executionManifest, null, 2)}\n`;
  if (fs.existsSync(executionManifestFile)) {
    if (sha(fs.readFileSync(executionManifestFile)) !== sha(executionManifestSerialized)) throw new Error("Frozen execution manifest mismatch");
  } else {
    atomicWrite(executionManifestFile, executionManifestSerialized, true);
  }
  const checkpointFile = path.join(outputDirectory, "V3_LIVE_VALIDATION_CHECKPOINT.json");
  let checkpoint = fs.existsSync(checkpointFile)
    ? readJson(checkpointFile)
    : initialCheckpoint(configurationHash, corpusDefinitions);
  checkpoint.executionManifest = path.relative(root, executionManifestFile).replace(/\\/g, "/");
  checkpoint.executionManifestHash = sha(executionManifestSerialized);
  if (checkpoint.configurationHash !== configurationHash) throw new Error("Existing checkpoint belongs to a different safe runtime configuration hash");
  const provider = new bridgeModule.ProductionV3ModelProvider(providerAdapter);
  const completed = new Set(checkpoint.completedCaseIds);
  const activeCorpora = blindGradingPath ? corpusDefinitions.slice(1) : corpusDefinitions.slice(0, 1);
  let blindGrading = null;
  if (blindGradingPath) {
    const round7Keys = corpusDefinitions[0].cases.map(item => `${corpusDefinitions[0].corpusId}:${item.caseId}`);
    if (round7Keys.some(key => !completed.has(key))) throw new Error("Round 7 First Pass must be completely frozen before blind grading is loaded");
    const packet = freezeRound7BlindPacket(outputDirectory, corpusDefinitions[0].cases);
    blindGrading = validateBlindGrading(blindGradingPath, packet);
    checkpoint.round7BlindGradingHash = blindGrading.gradingHash;
    checkpoint.round7BlindGradingValidated = true;
  }

  for (const corpus of activeCorpora) {
    for (const testCase of corpus.cases) {
      const caseKey = `${corpus.corpusId}:${testCase.caseId}`;
      const outputFile = path.join(outputDirectory, "raw", corpus.corpusId, `${testCase.caseId}.json`);
      if (completed.has(caseKey)) {
        if (!fs.existsSync(outputFile) || sha(fs.readFileSync(outputFile)) !== checkpoint.rawOutputHashes[caseKey]) {
          throw new Error(`Frozen output hash mismatch at ${caseKey}`);
        }
        continue;
      }
      if (fs.existsSync(outputFile)) {
        const existingHash = sha(fs.readFileSync(outputFile));
        checkpoint.rawOutputHashes[caseKey] = existingHash;
        checkpoint.completedCaseIds.push(caseKey);
        completed.add(caseKey);
      } else {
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
        const record = {
          classification: "REFERENCE_BLIND_PRODUCTION_SHADOW_RAW_OUTPUT",
          corpusId: corpus.corpusId,
          caseId: testCase.caseId,
          verbatimInput: testCase.verbatimInput,
          result
        };
        const serialized = `${JSON.stringify(record, null, 2)}\n`;
        atomicWrite(outputFile, serialized, true);
        checkpoint.rawOutputHashes[caseKey] = sha(serialized);
        checkpoint.completedCaseIds.push(caseKey);
        completed.add(caseKey);
      }
      const allKeys = corpusDefinitions.flatMap(item => item.cases.map(entry => `${item.corpusId}:${entry.caseId}`));
      checkpoint.resumeBoundary = allKeys.find(key => !completed.has(key)) ?? "COMPLETE";
      atomicWrite(checkpointFile, `${JSON.stringify(checkpoint, null, 2)}\n`);
    }
  }

  if (!blindGradingPath) {
    const packet = freezeRound7BlindPacket(outputDirectory, corpusDefinitions[0].cases);
    checkpoint.status = "V3_ROUND7_RAW_OUTPUT_FROZEN_AWAITING_BLIND_GRADING";
    checkpoint.resumeBoundary = "AWAITING_BLIND_GRADING";
    checkpoint.round7BlindPacketHash = packet.packetHash;
    atomicWrite(checkpointFile, `${JSON.stringify(checkpoint, null, 2)}\n`);
    const report = {
      status: checkpoint.status,
      classification: "CONSUMED_PRODUCTION_RUNTIME_EXECUTION_NOT_FRESH",
      configurationHash,
      completedCaseCount: checkpoint.completedCaseIds.length,
      round7BlindPacket: path.relative(root, packet.packetFile).replace(/\\/g, "/"),
      round7BlindPacketHash: packet.packetHash,
      referenceArtifactsLoadedDuringGeneration: false,
      expectedAnswersLoadedDuringGeneration: false,
      rawOutputFrozen: true,
      realProviderCalled: true,
      semanticValidationExecuted: false,
      nextRequiredCommand: "npm run validate:v3:live -- --blind-grading=<frozen-blind-grading.json>",
      secretValueEmitted: false
    };
    atomicWrite(path.join(outputDirectory, "V3_LIVE_VALIDATION_EXECUTION_REPORT.json"), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  checkpoint.status = "V3_PRODUCTION_RAW_OUTPUT_FROZEN_AWAITING_MANUAL_POST_FREEZE_AUDITS";
  checkpoint.resumeBoundary = "COMPLETE";
  atomicWrite(checkpointFile, `${JSON.stringify(checkpoint, null, 2)}\n`);
  const report = {
    status: checkpoint.status,
    classification: "CONSUMED_PRODUCTION_RUNTIME_EXECUTION_NOT_FRESH",
    configurationHash,
    corpusCounts: Object.fromEntries(corpusDefinitions.map(item => [item.corpusId, item.cases.length])),
    completedCaseCount: checkpoint.completedCaseIds.length,
    round7BlindGrading: blindGrading,
    checkpointFile: path.relative(root, checkpointFile).replace(/\\/g, "/"),
    resumeBoundary: checkpoint.resumeBoundary,
    referenceArtifactsLoadedDuringProviderGeneration: false,
    expectedAnswersLoadedDuringProviderGeneration: false,
    rawOutputFrozen: true,
    realProviderCalled: true,
    semanticValidationExecuted: false,
    nextRequiredStage: "ROUND7_P0_AND_FIXED40_FACT_SAFETY_REVIEW",
    secretValueEmitted: false
  };
  atomicWrite(path.join(outputDirectory, "V3_LIVE_VALIDATION_EXECUTION_REPORT.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => {
  console.error(`V3 live validation failed safely: ${error.message}`);
  process.exitCode = 1;
});
