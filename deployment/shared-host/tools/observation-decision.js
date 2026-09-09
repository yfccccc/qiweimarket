#!/usr/bin/env node
"use strict";

const fs = require("node:fs");

const REQUIRED_PATHS = ["externalPublic", "fixedSni", "candidateDirect", "serverHairpin"];
const REQUIRED_BOOLEAN_SIGNALS = [
  "authPass",
  "coreRoutesPass",
  "databasePass",
  "candidateHealthy",
  "tenantIsolationPass",
  "battleRecordDedupPass",
  "manualSendBoundaryPass",
];

function reject(message) {
  const error = new Error(message);
  error.code = "OBSERVATION_INPUT_REJECTED";
  throw error;
}

function validateSnapshot(snapshot, label) {
  if (!snapshot || typeof snapshot !== "object") reject(`${label} snapshot is required`);
  if (!snapshot.paths || typeof snapshot.paths !== "object") reject(`${label}.paths is required`);
  for (const path of REQUIRED_PATHS) {
    if (typeof snapshot.paths[path] !== "boolean") reject(`${label}.paths.${path} must be boolean`);
  }
  if (!snapshot.signals || typeof snapshot.signals !== "object") reject(`${label}.signals is required`);
  for (const signal of REQUIRED_BOOLEAN_SIGNALS) {
    if (typeof snapshot.signals[signal] !== "boolean") reject(`${label}.signals.${signal} must be boolean`);
  }
  if (typeof snapshot.signals.foreignDataLeaked !== "boolean") reject(`${label}.signals.foreignDataLeaked must be boolean`);
  for (const signal of ["p2037Delta", "restartDelta", "fiveXxDelta", "applicationErrorDelta"]) {
    if (!Number.isInteger(snapshot.signals[signal]) || snapshot.signals[signal] < 0) reject(`${label}.signals.${signal} must be a non-negative integer`);
  }
}

function validateRollbackTarget(target, expectedPort) {
  if (!target || typeof target !== "object") reject("sealedRollbackTarget is required");
  if (target.release !== "RC11" || target.host !== "127.0.0.1" || target.port !== expectedPort) {
    reject(`sealed rollback target must match RC11@127.0.0.1:${expectedPort}`);
  }
}

function rollback(reason, diagnosticRecheckCount = 0, port = 3212) {
  return {
    action: "ROLLBACK",
    classification: reason,
    diagnosticRecheckCount,
    rollbackTarget: `RC11@127.0.0.1:${port}`,
  };
}

function immediateFailure(snapshot) {
  const { paths, signals } = snapshot;
  if (!signals.tenantIsolationPass || signals.foreignDataLeaked || !signals.battleRecordDedupPass || !signals.manualSendBoundaryPass) {
    return "SECURITY_BOUNDARY_FAILURE";
  }
  if (!paths.candidateDirect) return "CANDIDATE_DIRECT_FAILURE";
  if (!signals.authPass || !signals.coreRoutesPass) return "AUTH_OR_CORE_ROUTE_FAILURE";
  if (!signals.databasePass || signals.p2037Delta > 0) return "DATABASE_FAILURE";
  if (!signals.candidateHealthy || signals.restartDelta > 0) return "CANDIDATE_HEALTH_FAILURE";
  if (signals.fiveXxDelta > 0 || signals.applicationErrorDelta > 0) return "FRONTDOOR_OR_APPLICATION_ERROR";
  return null;
}

function failedPaths(snapshot) {
  return REQUIRED_PATHS.filter((path) => !snapshot.paths[path]);
}

function evaluateObservation({ initial, recheck = null, priorExternalPublicFailure = false, sealedRollbackTarget }, expectedPort = 3212) {
  validateRollbackTarget(sealedRollbackTarget, expectedPort);
  const rollbackDecision = (reason, count = 0) => rollback(reason, count, expectedPort);
  validateSnapshot(initial, "initial");

  const initialImmediate = immediateFailure(initial);
  if (initialImmediate) return rollbackDecision(initialImmediate);

  const initialFailedPaths = failedPaths(initial);
  if (initialFailedPaths.length >= 2) return rollbackDecision("MULTI_PATH_FAILURE");
  if (!initial.paths.externalPublic && priorExternalPublicFailure) return rollbackDecision("CONSECUTIVE_EXTERNAL_PUBLIC_FAILURE");
  if (initialFailedPaths.length === 0) {
    return { action: "CONTINUE", classification: "ALL_PATHS_HEALTHY", diagnosticRecheckCount: 0, rollbackTarget: null };
  }

  if (recheck === null) {
    return { action: "DIAGNOSTIC_RECHECK_REQUIRED", classification: "SINGLE_PATH_ANOMALY", diagnosticRecheckCount: 1, rollbackTarget: null };
  }

  validateSnapshot(recheck, "recheck");
  const recheckImmediate = immediateFailure(recheck);
  if (recheckImmediate) return rollbackDecision(recheckImmediate, 1);
  const recheckFailedPaths = failedPaths(recheck);
  if (recheckFailedPaths.length >= 2) return rollbackDecision("MULTI_PATH_FAILURE", 1);
  if (!initial.paths.externalPublic && !recheck.paths.externalPublic) return rollbackDecision("CONSECUTIVE_EXTERNAL_PUBLIC_FAILURE", 1);

  if (!initial.paths.serverHairpin && recheck.paths.externalPublic && recheck.paths.fixedSni && recheck.paths.candidateDirect) {
    return { action: "CONTINUE", classification: "HAIRPIN_PATH_ANOMALY", diagnosticRecheckCount: 1, rollbackTarget: null };
  }
  if (recheckFailedPaths.length === 0) {
    return { action: "CONTINUE", classification: "TRANSIENT_SINGLE_PATH_ANOMALY", diagnosticRecheckCount: 1, rollbackTarget: null };
  }
  return rollbackDecision("PERSISTENT_PATH_FAILURE", 1);
}

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, "utf8"));
}

if (require.main === module) {
  try {
    const [initialPath, recheckPath, topologyArgument] = process.argv.slice(2);
    if (!initialPath) reject("usage: observation-decision.js <initial.json> [recheck.json]");
    const input = readJson(initialPath);
    if (recheckPath) input.recheck = readJson(recheckPath);
    if (topologyArgument && topologyArgument !== "--topology-upstream-invalid") reject("unknown topology decision input");
    let expectedPort = 3212; // Historical standalone fixtures; operation entries supply context.
    if (topologyArgument || process.env.MARKETCLAW_ROLLBACK_PORT) {
      const { requireTopologyState } = require("./nginx-upstream-transform");
      const env = process.env;
      requireTopologyState(env.MARKETCLAW_ACTIVE_PORT, env.MARKETCLAW_CANDIDATE_PORT, env.MARKETCLAW_ROLLBACK_PORT, env.MARKETCLAW_OCCUPIED_DARK_PORT, env.MARKETCLAW_DEPLOYMENT_PHASE, env.MARKETCLAW_EXPECTED_ACTIVE_PORT);
      expectedPort = Number(env.MARKETCLAW_ROLLBACK_PORT);
    }
    const evaluated = evaluateObservation(input, expectedPort); // Input validation is never skipped.
    const result = topologyArgument ? rollback("TOPOLOGY_UPSTREAM_INVALID", 0, expectedPort) : evaluated;
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (result.action === "ROLLBACK") process.exitCode = 2;
    if (result.action === "DIAGNOSTIC_RECHECK_REQUIRED") process.exitCode = 3;
  } catch (error) {
    process.stderr.write(`observationDecision=REJECTED reason=${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { evaluateObservation };
