# RC13_READONLY_QUERY_LIFECYCLE_CONTRACT_REPAIR_V1

## Metadata

- Version ID: `RC13_READONLY_QUERY_LIFECYCLE_CONTRACT_REPAIR_V1`
- Date: `2026-09-02`
- Status: `READY_FOR_MERGE`
- Modules: staged readonly-query Authority, initial preflight controller, topology capacity gate, backup isolated-restore verification, candidate migration health gate, deterministic package closure
- Baseline commit: `bd78a2bf43e2138cf08d5403afdd82ec3929886d`
- Result implementation commits/PR/package: `365357e800a83024feb833ad2b1aa1922bda10f7`, `832e568`, `7e8328e` / PR #34 / post-merge package `PENDING`

## Objective

Resolve the V9 sealed readonly-controller contract contradiction locally without accessing production, uploading a package, creating credentials, submitting a login, starting RC13, switching traffic or rolling back. The goal is one explicit, dependency-correct and fail-closed scheduling point for every one of the six authorized readonly queries, not six mechanically forced calls in the pre-upload controller.

## Baseline Before Change and Root Cause

V9 window `20260902T032840+0800` stopped locally at `LOCAL_SEALED_INITIAL_READONLY_CONTROLLER_CONTRACT_GATE`. Its retained evidence proves PR #33 had merged at `bd78a2bf43e2138cf08d5403afdd82ec3929886d`, 10/10 checks passed, all 93 package objects and the 407-item dependency closure verified, clean room passed, secret hits were zero, and production was never connected. The v5 Authority declared six readonly entries but had no phase assignment. The initial preflight correctly dispatched only synthetic identity count, while V9 interpreted all six Authority entries as pre-upload obligations.

That interpretation was impossible to satisfy truthfully. The capacity query is an execution-root topology-snapshot precondition. The restored-table query requires a fresh dump to be restored into a newly created temporary database. The three migration queries belong to dark-candidate health reconciliation, and `migration-count` was defined but had no scheduling call. The root cause is therefore `AUTHORITY_LACKED_QUERY_LIFECYCLE_AND_UNIQUE_DISPATCH_SEMANTICS`, not an initial-controller omission of five executable queries.

## Changes

- Upgrade `READONLY_QUERY_AUTHORITY.properties` from schema/Authority version 1 to version 2 and formally assign all six entries to four existing lifecycle semantics:
  - `PRODUCTION_INITIAL_READONLY_GATE`: synthetic identity count (1).
  - `FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION`: database capacity (1).
  - `BACKUP_ISOLATED_RESTORE_VERIFY`: restored table count (1).
  - `CANDIDATE_HEALTH_CHECK`: migration count, ordered names and exception counts (3).
- Record for every query its phase, controller, executor, sealed SQL path, result schema, command ID, command label and database target.
- Make the pre-upload PowerShell controller verify and read the sealed Authority, select all and only entries in the initial phase, reject unavailable database targets, and stream each sealed SQL asset over stdin with `ON_ERROR_STOP=1`.
- Make the shared Bash runner reject phase mismatches and require an explicit temporary database name for restored-table verification.
- Give `migration-count` a unique call in `health-check.sh` and reconcile its value with the completed-name set size.
- Preserve unique scheduling: capacity runs only from the topology precondition entry, restored-table count only after `createdb` and successful `pg_restore`, and migration queries only from candidate health.
- Persist separate atomic `STARTED` and terminal records for every attempted query with lifecycle phase, stable command metadata, numeric terminal exit, primary/cleanup exits and redacted stderr hash.
- Preserve a primary SQL/transport failure when cleanup also fails; a cleanup-only failure remains terminal.
- Expand fail-closed contract mutation tests without adding a package file, preserving the complete 407-item runtime dependency closure.

## Tests and Results

- Readonly Authority v2 and lifecycle coverage verifier: PASS; 6 authorized, 1 initial, 1 post-restore, 0 unassigned, 0 duplicate dispatch.
- Lifecycle mutation gate: PASS; missing dispatch, duplicate dispatch, phase mismatch, initial-controller mismatch, unsealed SQL, unassigned entry and duplicate entry are rejected.
- Sealed Bash runner: PASS; 21 cases including all query schemas, cross-phase rejection, absent temporary database, SQL/child failures, SQL plus cleanup failure, cleanup-only failure and redaction.
- Initial PowerShell controller: PASS; 14 cases including synthetic identity success, SSH/remote/Docker/psql/SQL failures, malformed output, sensitive stderr and SQL plus cleanup failure.
- Capacity wrapper: PASS; 7 cases with exact sealed stdin SQL and no later-stage call after failure.
- Execution-root contract: PASS; Windows model gates pass and Linux kernel noexec proof remains a required CI gate.
- Runtime dependency lock: PASS; `407`, forbidden/unsealed `0`, unknown `0`.
- Full RC8/shared-host regression: PASS; all 24 child gates completed, including execution roots, lifecycle Authority, observation, rollback, security, package provenance and clean-room coverage.
- Static/build gates: scope guard PASS, TypeScript PASS, Prisma validation PASS and production Next.js build PASS.
- Package fail-closed/determinism and clean-room replay embedded in the RC8 gate: PASS; package test secret scan hits `0`, synthetic remaining `0`, production accessed `false`.
- PR #34 initial remote run: 8/10 PASS. `shared-host release chain` and `release-gate` failed only in the real Linux kernel-noexec test fixture because the capacity wrapper's new transitive `sealed-readonly-query.sh` dependency was not copied into that isolated fixture. The production package manifest already included the runner; no runtime gate was bypassed.
- Linux-fixture correction: add the sealed runner to the isolated kernel package and add a platform-independent structural assertion for that transitive dependency. Local execution-root regression returns 21/21 PASS; the corrected remote rerun remains pending.
- PR #34 second remote run: again 8/10 PASS. The real kernel-noexec fixture passed, then Linux correctly exposed that source-checkout mode `0644` made direct nested runner execution fail in the capacity regression. All four Bash controllers now invoke the nested sealed runner through its declared `bash` interpreter, matching the existing final-package execution contract; Authority verification and a platform-independent capacity assertion enforce this without relying on execute bits. A third remote rerun remains pending.
- PR #34 third remote run: 10/10 PASS on exact head `7e8328e34de32a8a6e936d99fdb3d2bc525a1a29`, including the real Linux kernel-noexec test, shared-host release chain, Release Gate and security scan.

## Current Conclusion

The contract and all required local and remote gates are internally consistent. PR #34 is `MERGEABLE/CLEAN` and ready for human merge. Repository history states only that an operations branch may merge after all gates pass; it does not explicitly authorize this task to merge automatically, so the task stops at `READY_FOR_MERGE`. No post-merge package may be generated yet. This status does not authorize production access, package upload, credentials, login, candidate start, cutover or rollback. V9 remains closed and may not be resumed.

## Known Risks, Open Items and Rollback

- Linux CI must re-prove the real noexec execution-root behavior and all remote checks must pass on the exact PR head.
- A post-merge package may be built only from a clean detached fetched merge commit, twice, with byte-identical archive and Manifest hashes and package-only clean-room replay.
- Any test, Authority, hash, dependency, package, secret or PR-check drift is `BLOCKED_SAFE`.
- Before merge, rollback is closing the dedicated PR. After merge, rollback is reverting only this operations contract repair. No application, schema, migration, Tag, image, database or production rollback belongs to this task.

## Related Versions

- `RC13_SEALED_INITIAL_READONLY_QUERY_AND_EXIT_PROPAGATION_REPAIR_V1`
  - Relationship: immediate V9 package baseline and six-query sealed SQL inventory.
  - Reason: its Authority v1 sealed bytes and first-failure rules are retained, while its missing lifecycle semantics are formally corrected rather than silently reinterpreted.
- `RC13_EXECUTION_ROOT_NOEXEC_COMPATIBILITY_REPAIR_V1`
  - Relationship: execution-root and state-root placement contract.
  - Reason: capacity and later package queries remain execution-root entries; only the initial query may run before upload through the local controller.
- `RC13_DATABASE_CAPACITY_QUERY_QUOTING_REPAIR_V1`
  - Relationship: fixed stdin SQL and `ON_ERROR_STOP` precedent.
  - Reason: capacity now uses the common phase-bound sealed runner without reintroducing quoting or masked-exit paths.
- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`
  - Relationship: atomic telemetry, stderr redaction and cleanup evidence.
  - Reason: every query now has STARTED/terminal evidence and the first failure survives cleanup.
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
  - Relationship: immutable archive, modes and caller reachability.
  - Reason: all controllers, Authority and SQL remain sealed package objects with explicit callers.
- `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`
  - Relationship: child status propagation.
  - Reason: no later success or cleanup result may replace a failed readonly child.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: source of topology, backup/restore and candidate migration consumers.
  - Reason: real dependencies determine phase assignment; restored-table count cannot run until the temporary restore exists.
- `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`, `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`, `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`
  - Relationship: deterministic package, runtime closure and immutable application identity.
  - Reason: the repair preserves 407 classified dependencies, zero unsealed inputs and fixed RC13 application/image identities.
- `RC13_HAIRPIN_OBSERVATION_GATE_V1`, `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - Relationship: observation, authentication, tenant and rollback safety boundaries.
  - Reason: no lifecycle correction may weaken candidate, security, observation or verified rollback gates.

## Historical Records Actually Read and Decision Impact

The recent three original records read were `RC13_SEALED_INITIAL_READONLY_QUERY_AND_EXIT_PROPAGATION_REPAIR_V1`, `RC13_EXECUTION_ROOT_NOEXEC_COMPATIBILITY_REPAIR_V1` and `RC13_DATABASE_CAPACITY_QUERY_QUOTING_REPAIR_V1`. Direct related originals then read were `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`, `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`, `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`, `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`, `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`, `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`, `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`, `RC13_HAIRPIN_OBSERVATION_GATE_V1` and `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`.

The retained V8 and V9 `FINAL_RESULT.properties` and `BLOCKED_SAFE_REPORT.md` files were also read directly. V8 fixed the original masked-exit fact without supplying a numeric historical child exit. V9 fixed the local contract failure, six-entry inventory, one initial dispatch, 407 dependency count and zero production actions. These facts caused the design to formalize four phases, keep only one pre-upload database query, require restored database existence, add the missing migration-count schedule, and retain package and production stop rules.

## Evidence

- Repository-external V8 evidence: `marketclaw-rc13-final-production-activation-v8/20260901T231648+0800/` (read only).
- Repository-external V9 evidence: `marketclaw-rc13-final-production-activation-v9/20260902T032840+0800/` (read only).
- `deployment/shared-host/READONLY_QUERY_AUTHORITY.properties`.
- Final local/remote/package evidence path: `PENDING`.

## Index Update

- `docs/version-history/INDEX.md` updated: true
