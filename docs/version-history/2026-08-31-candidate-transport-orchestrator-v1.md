# CANDIDATE_TRANSPORT_ORCHESTRATOR_V1

## Metadata

- Version ID: `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`
- Date: `2026-08-31`
- Status: `IN_PROGRESS`
- Modules: candidate transport preflight, temporary edge observability, outer task status propagation, final package tests
- Baseline commit: `bb08fa7fd58f32e9d56fa18fafe363d4abd2fc63`
- Result commit/PR: pending operations-only PR

## Objective

Eliminate the unobserved temporary-edge startup path that produced curl exit 7 and ensure every child failure is explicitly propagated by the package outer runner. Stop after a credential-free RC13 transport preflight; do not switch production or run a business gate.

## Baseline Before Change

- Production remains RC11 at `127.0.0.1:3212`; RC13 is stopped and is not referenced by production upstream.
- The exact package execution contract and transferred hash passed in the preceding task.
- Its one authorized candidate attempt failed at the first login request with curl 7/HTTP 000 before reaching the edge or RC13.
- The package-external runner omitted lowercase `e`, did not persist Nginx start/PID/listener evidence, and wrote a hard-coded outer PASS after the inner gate had correctly failed.
- Synthetic cleanup, non-synthetic fingerprint and sensitive-value scans passed; this task creates no fixtures or credentials.

## Changes

- Add a credential-free ordered transport preflight for direct health, Nginx test/start/PID/listener, TLS/SNI, unauthenticated 401 and access-log correlation.
- Add a repository-owned temporary Nginx renderer fixed to loopback, `market.zhengmu.cn` and `RC13@3213`; it includes the production Lua module search path and references the existing Basic Auth file without generating or receiving a credential.
- Bound listener readiness to at most ten seconds and capture the listener again at request time.
- Add an outer orchestrator that explicitly captures and propagates child exit codes and verifies the child's machine-readable result.
- Add fault injection for exit codes 1, 7 and 126 plus internal-FAIL/zero-exit rejection.
- Add the new scripts and caller metadata to the final package manifest and call graph.

## Tests and Evidence

- Static shell/call-graph tests: pending.
- Failure propagation injection 1/7/126: pending.
- RC8 shared-host regression and full CI: pending.
- PR merge and post-merge exact package: pending.
- Credential-free server transport preflight: pending.

## Current Conclusion

Implementation is in progress. No production upstream, backup, application object, image, credential, Cookie or WeCom message has been changed. A readiness conclusion is prohibited until CI, merge, exact package transfer reconciliation and the server preflight all pass.

## Risks, Open Items, and Rollback

- The historical temporary runtime was already removed, so its exact Nginx start exit and PID cannot be reconstructed; new evidence must be prospective and must not rewrite the old record.
- If the server preflight fails, stop RC13, remove the loopback edge/runtime, verify production remains RC11 and conclude `BLOCKED_SAFE`.
- Code rollback is a revert of this operations-only PR. No application or database rollback is involved.

## Related Versions

- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
  - Relationship: direct predecessor for explicit interpreter and exact-package rules.
  - Reason: the new orchestrator must preserve the no-execute-bit dependency and exact transferred package contract.
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - Relationship: same edge parity and fail-closed acceptance tooling.
  - Reason: a 401 at the temporary edge is expected before credentials, and edge failures cannot be mapped to application security defects.
- `RC13_HAIRPIN_OBSERVATION_GATE_V1`
  - Relationship: same multi-path attribution discipline.
  - Reason: transport evidence must distinguish a missing local listener from an RC13 failure without retrying a business assertion.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: same RC11/RC9/RC13 topology.
  - Reason: the repair cannot modify upstream and may expose the temporary edge only on a loopback high port.

## Historical Records Actually Read and Impact

- Recent: `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`, `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`, `RC13_HAIRPIN_OBSERVATION_GATE_V1`.
- Followed: `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`.
- They required operations-only changes, explicit interpreters, exact failure attribution, a fixed RC11 production target, loopback-only candidate exposure and no credential/business execution before a new confirmation.

## Index Update

- `docs/version-history/INDEX.md` updated: true
