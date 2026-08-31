"use strict";

const assert = require("node:assert/strict");
const { evaluateObservation } = require("../tools/observation-decision");

const rollback = { release: "RC11", host: "127.0.0.1", port: 3212 };
const healthy = () => ({
  paths: { externalPublic: true, fixedSni: true, candidateDirect: true, serverHairpin: true },
  signals: {
    authPass: true,
    coreRoutesPass: true,
    databasePass: true,
    candidateHealthy: true,
    tenantIsolationPass: true,
    foreignDataLeaked: false,
    battleRecordDedupPass: true,
    manualSendBoundaryPass: true,
    p2037Delta: 0,
    restartDelta: 0,
    fiveXxDelta: 0,
    applicationErrorDelta: 0,
  },
});
const evaluate = (initial, recheck = null, extra = {}) => evaluateObservation({
  initial,
  recheck,
  priorExternalPublicFailure: false,
  sealedRollbackTarget: rollback,
  ...extra,
});

const hairpin = healthy();
hairpin.paths.serverHairpin = false;
const hairpinResult = evaluate(hairpin, healthy());
assert.equal(hairpinResult.action, "CONTINUE");
assert.equal(hairpinResult.classification, "HAIRPIN_PATH_ANOMALY");
assert.equal(hairpinResult.diagnosticRecheckCount, 1);

const twoPaths = healthy();
twoPaths.paths.serverHairpin = false;
twoPaths.paths.fixedSni = false;
assert.equal(evaluate(twoPaths).classification, "MULTI_PATH_FAILURE");

const candidate = healthy();
candidate.paths.candidateDirect = false;
assert.equal(evaluate(candidate).classification, "CANDIDATE_DIRECT_FAILURE");

const security = healthy();
security.signals.tenantIsolationPass = false;
const securityResult = evaluate(security, healthy());
assert.equal(securityResult.classification, "SECURITY_BOUNDARY_FAILURE");
assert.equal(securityResult.diagnosticRecheckCount, 0);

const external = healthy();
external.paths.externalPublic = false;
assert.equal(evaluate(external, healthy(), { priorExternalPublicFailure: true }).classification, "CONSECUTIVE_EXTERNAL_PUBLIC_FAILURE");

for (const result of [evaluate(twoPaths), evaluate(candidate), securityResult]) {
  assert.equal(result.rollbackTarget, "RC11@127.0.0.1:3212");
}
assert.throws(
  () => evaluateObservation({ initial: healthy(), sealedRollbackTarget: { release: "RC11", host: "127.0.0.1", port: 3210 } }),
  /RC11@127\.0\.0\.1:3212/
);

console.log("observationDecisionTests=PASS hairpinSinglePathContinue=true diagnosticRecheckExactlyOnce=true multiPathRollback=true candidateDirectRollback=true securityBoundaryImmediateRollback=true rollbackTarget=RC11@127.0.0.1:3212");
