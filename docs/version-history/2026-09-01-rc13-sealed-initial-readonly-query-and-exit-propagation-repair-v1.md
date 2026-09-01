# RC13_SEALED_INITIAL_READONLY_QUERY_AND_EXIT_PROPAGATION_REPAIR_V1

## Metadata

- Version ID: `RC13_SEALED_INITIAL_READONLY_QUERY_AND_EXIT_PROPAGATION_REPAIR_V1`
- Date: `2026-09-01`
- Status: `READY_FOR_DRAFT_PR`
- Modules: initial pre-upload preflight, sealed SQL assets, SSH/stdin transport, exit propagation, package Authority
- Baseline commit: `d5bb505c8b1af6df000a627a9211153b5c65e42a`
- Result commit/PR: `PENDING`

## Objective

Repair the V8 initial production read-only gate entirely locally. No production access, upload, credential creation, database mutation, candidate start or cutover is authorized. V8 evidence is retained read-only and V8 may not be resumed.

## Baseline Before Change and Evidence-Bounded Root Cause

The retained V8 report proves that the first synthetic-identity SSH command reached a remote-shell parse error before a valid `psql` invocation. A second compound probe then reached `psql`, but malformed user/database propagation caused that child to fail; a following temporary-auth artifact-count command exited zero, so the compound SSH command returned the later zero instead of the primary database failure. The wrapper consequently did not stop at the first nonzero. The evidence does not prove any synthetic identity count, so `OLD_RC13_SYNTHETIC_IDENTITY_COUNT_EQUALS_ZERO` remained the first unproven gate.

The affected interpretation chain was PowerShell → SSH → remote shell → `docker exec` → container shell → `psql`. Nested command construction let quoting and variable expansion cross those layers. The original `psql` exit was not captured immediately and the next semicolon-separated command replaced the observable status.

The two retained V8 files do not contain a numeric child exit code, a predefined command label, or a persisted redacted stderr artifact. Those values are therefore `UNAVAILABLE_NOT_RECORDED_IN_V8_EVIDENCE`; this record does not guess them. The repair closes that exact telemetry gap by assigning fixed command IDs/labels and recording the immediate child exit plus redacted stderr hash for every new invocation.

The repository inventory found six production read-only database query entries. Before this repair one was sealed (capacity) and five were unsealed (initial synthetic identity count, migration count, migration names, migration exception counts, restored table count). Two masked-exit risks were bounded: the V8 compound initial probe and the migration-name producer pipeline in `health-check.sh`.

## Changes

- Added repository-owned `.sql` assets for every read-only query. Each uses `BEGIN READ ONLY`, a fixed SELECT, and `ROLLBACK`.
- Added one sealed runner that sends exact SQL bytes over stdin to fixed `psql -X -qAt -v ON_ERROR_STOP=1`; it rejects empty, nonnumeric, extra-row, truncated and schema-invalid output.
- Added a local pre-upload PowerShell controller. It streams a host-only gate and the synthetic identity SQL in two independent SSH stdin invocations and persists no remote file.
- Added a minimal Node SSH stdin transport so PowerShell captures `$LASTEXITCODE` immediately after every external invocation.
- Preserved the primary failure independently from secondary cleanup failure and atomically records the stage, command, source line, exact exit, redacted stderr path and SHA-256.
- Replaced all production `psql -c` query paths and removed the migration-query producer pipeline that could mask its nonzero status.
- Added `READONLY_QUERY_AUTHORITY.properties` plus a verifier and bound it into build, archive verification, clean-room validation, the file Manifest and runtime closure.
- No dynamic SQL, `eval`, remount, production file, database write or application behavior change was introduced.

## Experiments, Tests, and Performance Results

Required local fault injection covers SSH, remote shell, Docker exec, missing/failing psql, SQL error, `ON_ERROR_STOP`, empty/non-numeric/multiple/truncated output, sensitive stderr, first-command failure followed by successful recording, simultaneous primary and cleanup failure, and the successful exact-zero result. All failure cases prove upload, backup, start, login and cutover calls remain zero. Full regression and remote CI results are recorded in the final task evidence after completion.

## Current Conclusion

Implementation is not authority for V9 until the Draft PR passes every required remote check, is merged, and two detached-main package builds match byte-for-byte. The v4 package becomes `SUPERSEDED_DO_NOT_UPLOAD` only when the repair merge is complete.

## Known Risks and Open Items

- Known risks: remote CI and deterministic post-merge package evidence remain pending.
- Open items: Draft PR checks, merge, detached-main rebuild and final package verification.
- Assumptions requiring confirmation: none; V8 facts are limited to retained evidence.

## Rollback Conditions and Procedure

Before merge, close the Draft PR. After merge, revert only the operations repair commit. Never use either action to resume V8 or access production.

## Related Versions

- `RC13_EXECUTION_ROOT_NOEXEC_COMPATIBILITY_REPAIR_V1`
  - Relationship: immediate baseline and dual-root execution contract.
  - Reason: new controllers execute only from the immutable package root while evidence stays in the noexec state root.
- `RC13_DATABASE_CAPACITY_QUERY_QUOTING_REPAIR_V1`
  - Relationship: fixed SQL/stdin/`ON_ERROR_STOP` precedent.
  - Reason: its safe transport is generalized to every production read-only query.
- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`
  - Relationship: atomic telemetry and first-failure evidence.
  - Reason: primary exit and redacted stderr must remain durable across cleanup.
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
  - Relationship: immutable package Manifest, modes and entry ownership.
  - Reason: all new controllers and SQL assets must be sealed package objects.
- `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`
  - Relationship: explicit child status propagation.
  - Reason: no later command may reinterpret a failed child as PASS.
- `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`
  - Relationship: deterministic fail-closed package identity.
  - Reason: read-only query Authority becomes part of the same offline verification chain.
- `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`
  - Relationship: package-only runtime closure.
  - Reason: initial preflight cannot depend on unsealed network downloads or old-window files.
- `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`
  - Relationship: Release Manifest Authority baseline.
  - Reason: query repair must not alter application/image identity.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: production database, backup and restore query consumers.
  - Reason: all topology-bound read-only queries are included in the inventory.
- `RC13_HAIRPIN_OBSERVATION_GATE_V1`
  - Relationship: observation-period remote command semantics.
  - Reason: observation and rollback remain fail-closed and cannot inherit a masked status.
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - Relationship: security and rollback gates.
  - Reason: this repair cannot weaken tenant, authentication, cleanup or rollback gates.

## Historical Records Actually Read

### Recent Versions

- `RC13_EXECUTION_ROOT_NOEXEC_COMPATIBILITY_REPAIR_V1`: preserved dual-root/noexec rules.
- `RC13_DATABASE_CAPACITY_QUERY_QUOTING_REPAIR_V1`: supplied the fixed stdin SQL precedent.
- `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`: preserved current release identity Authority.

### Relevant Historical Versions Followed

- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`, `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`, `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`, `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`, `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`, `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`, `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`, and `RC13_HAIRPIN_OBSERVATION_GATE_V1` were read from their original records and constrain telemetry, packaging, child status, topology, runtime closure, security, observation and rollback behavior.

## Evidence

- `marketclaw-rc13-final-production-activation-v8/20260901T231648+0800/FINAL_RESULT.properties` — retained read-only V8 terminal facts.
- `marketclaw-rc13-final-production-activation-v8/20260901T231648+0800/BLOCKED_SAFE_REPORT.md` — retained read-only control-flow evidence.
- `deployment/shared-host/READONLY_QUERY_AUTHORITY.properties` — sealed query inventory and asset hashes.

## Index Update

- `docs/version-history/INDEX.md` updated: true
