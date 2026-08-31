# FINAL_PACKAGE_EXECUTION_CONTRACT_V1

## Metadata

- Version ID: `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
- Date: `2026-08-31`
- Status: `IN_PROGRESS`
- Modules: shared-host final package, shell invocation contract, package manifest, Linux extraction regression
- Baseline commit: `bd46fd59e1336fce2c14e6dfddc0db1c24899188`
- Result commit/PR: pending operations-only PR

## Objective

Eliminate the final production package's dependence on accidentally preserved nested shell execute bits, prove the complete cutover/rollback/minute-zero call graph from one extracted archive, and retain RC11@3212 without any production switch in this task.

## Baseline Before Change

- Production was safely rolled back to RC11@127.0.0.1:3212 after the only cutover in the prior window.
- The first minute-zero edge assertion passed with 401. Direct execution of a readable but non-executable `curl-basic-wrapper.sh` then returned exit 126 before the authenticated request reached Nginx or RC13.
- PR #23's incremental assertion gate had not started; no application or security failure was proven.
- Existing rollback nesting already used explicit `sh`, but deploy and verify still directly invoked `health-check.sh`.

## Changes

- Add repository-owned outer cutover, rollback and minute-zero package entries.
- Invoke every nested shell through its declared `sh` or `bash` interpreter.
- Add readable-helper fail-closed diagnostics and remove wrapper execute-bit dependence from the API gate.
- Add a final-package manifest generator for hashes, sizes, newline modes, modes, expected owner, interpreter and callers.
- Add archive/extraction destructive regression coverage with all nested execute bits removed.

## Tests and Evidence

- Windows static and existing observable API-gate tests: PASS.
- Clean Linux archive/extraction test: PASS for commit `0db3e387d0c4db78ff315962c3e2165a2b19c8bc`; 36/36 manifest entries matched, CRLF hits were zero, the destructive no-execute-bit call graph passed with 15 minute-zero/API records, and production upstream was unchanged.
- Full CI, PR merge, exact post-merge archive hashes, final server extraction and candidate gate: pending.

## Current Conclusion

The implementation is locally in progress. No production upstream, backup, application object, image or WeCom message has been changed. `READY_FOR_NEW_CHANGE_WINDOW` is prohibited until the exact post-merge package has passed Linux extraction, transfer/hash reconciliation, one RC13-only candidate gate and cleanup.

## Risks, Open Items, and Rollback

- Open items: Linux package test; PR and CI; merge; exact package generation and transfer; separately authorized credentials; candidate-only gate and cleanup.
- If any package, CI, hash, candidate or cleanup proof is incomplete, remain `BLOCKED_SAFE` with production on RC11.
- Code rollback is a revert of the operations-only PR; no application image or database rollback is involved.

## Related Versions

- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - Relationship: same nested execute-bit and acceptance-wrapper failure class.
  - Reason: explicit interpreter invocation must extend from rollback to every final-package edge.
- `RC13_HAIRPIN_OBSERVATION_GATE_V1`
  - Relationship: same observation-to-rollback call chain.
  - Reason: the observer must retain explicit `sh` rollback invocation and fail-closed decisions.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: same fixed RC11/RC9/RC13 ports and atomic script.
  - Reason: the packaging repair cannot change topology or authorize a switch.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
  - Relationship: same immutable release identity and deployment scripts.
  - Reason: the final package must originate from reviewed ops main without changing the application image.

## Historical Records Actually Read and Impact

- Recent: `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`, `RC13_HAIRPIN_OBSERVATION_GATE_V1`, `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`.
- Followed: `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`.
- These records fixed the rollback target at RC11@3212, preserved fail-closed application/security semantics, prohibited image/Tag/Release changes, and required the repair to remain operations-only.

## Index Update

- `docs/version-history/INDEX.md` updated: true
