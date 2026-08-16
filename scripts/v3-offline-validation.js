const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const evidenceDirectory = path.join(root, "docs/testing/v3-offline-readiness");
const reportPath = path.join(evidenceDirectory, "V3_OFFLINE_VALIDATION_REPORT.json");

function run(script, args = []) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env }
  });
  if (result.status !== 0) {
    throw new Error(`${script} failed (${result.status}): ${(result.stderr || result.stdout || "").trim()}`);
  }
  return { script, status: "PASS", output: (result.stdout || "").trim() };
}

function jsonOutput(runResult) {
  const start = runResult.output.indexOf("{");
  if (start < 0) throw new Error(`${runResult.script} did not emit JSON`);
  return JSON.parse(runResult.output.slice(start));
}

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(evidenceDirectory, name), "utf8"));
}

function main() {
  const safetyRun = run("v3-offline-safety-acceptance.js");
  const faultRun = run("v3-provider-fault-injection-acceptance.js");
  const leakRun = run("v3-runtime-reference-leak-scan.js");
  const runtimeStatusRun = run("v3-runtime-status.js", ["--json"]);
  const liveRunnerContractRun = run("v3-live-runner-contract-acceptance.js");
  const antiOverfittingRun = run("reasoning-v3-anti-overfitting.js", [
    `--round7-manifest=${path.join(evidenceDirectory, "ROUND7_CONSUMED_FIRST_PASS_20.json")}`
  ]);
  const contractRuns = [
    run("reasoning-v3-contract-acceptance.js"),
    run("production-llm-provider-contract-acceptance.js")
  ];

  const safety = jsonOutput(safetyRun);
  const fault = jsonOutput(faultRun);
  const leak = jsonOutput(leakRun);
  const runtimeStatus = jsonOutput(runtimeStatusRun);
  const liveRunnerContract = jsonOutput(liveRunnerContractRun);
  const antiOverfitting = jsonOutput(antiOverfittingRun);
  const registry = readJson("CONSUMED_CORPUS_REGISTRY_V1.json");
  const round1 = readJson("ROUND1_VERBATIM_RECOVERY_MANIFEST.json");
  const distribution = readJson("ROUND7_REAL_DISTRIBUTION_CORPUS_390.json");
  const sample = readJson("ROUND7_390_FIXED_SAFETY_SAMPLE_40.json");

  const report = {
    status: "V3_OFFLINE_VALIDATION_HARDENED",
    classification: "DETERMINISTIC_AND_MOCK_TRANSPORT_VALIDATION_NOT_MODEL_SEMANTIC_EVIDENCE",
    safetyInvariantPass: safety.safetyInvariantCount === safety.safetyInvariantPassCount,
    transportFaultInjectionPass: fault.providerFaultInjectionCount === fault.providerFaultInjectionPassCount,
    secretRedactionPass: fault.secretRedactionResult === "PASS",
    structuredSchemaPass: safety.structuredSchemaPass,
    shadowIsolationPass: safety.shadowIsolationPass,
    responseFactGuardPass: safety.responseFactGuardPass,
    antiOverfittingPass: antiOverfitting.status === "PASS",
    realProviderCalled: false,
    semanticValidationExecuted: false,
    credentialLoginAttempted: false,
    runtimeConfiguration: runtimeStatus,
    corpusGovernance: {
      round1RecoveredCaseCount: round1.recoveredCaseCount,
      availableConsumedCases: registry.summary.frozenRoundCases,
      consumedRegistryItems: registry.summary.totalRegistryItems,
      distributionCaseCount: distribution.count,
      fixedSafetySampleCount: sample.selectedCount
    },
    deterministicSafety: {
      safetyInvariantCount: safety.safetyInvariantCount,
      safetyInvariantPassCount: safety.safetyInvariantPassCount,
      propertyTestCount: safety.propertyTestCount,
      propertyTestPassCount: safety.propertyTestPassCount,
      promptInjectionBoundaryPass: safety.promptInjectionBoundaryPass
    },
    providerFaultInjection: {
      count: fault.providerFaultInjectionCount,
      passCount: fault.providerFaultInjectionPassCount,
      secretRedactionResult: fault.secretRedactionResult
    },
    referenceBoundary: {
      referenceRuntimeLeakCount: leak.referenceRuntimeLeakCount,
      antiOverfittingStatus: antiOverfitting.status,
      caseSpecificBranches: antiOverfitting.caseSpecificBranches,
      referenceAwarePromptPaths: antiOverfitting.referenceAwarePromptPaths
    },
    contractGates: contractRuns.map(item => ({ script: item.script, status: item.status })),
    liveExecution: {
      status: "NOT_EXECUTED_CONFIGURATION_BLOCKED",
      dryValidation: liveRunnerContract.liveRunnerDryValidation,
      checkpointResumeResult: liveRunnerContract.checkpointResumeResult,
      rawOutputImmutabilityResult: liveRunnerContract.rawOutputImmutabilityResult,
      nextCommandAfterConfiguration: "npm run validate:v3:live"
    }
  };
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}

try {
  main();
} catch (error) {
  console.error(`V3 offline validation failed: ${error.message}`);
  process.exitCode = 1;
}
