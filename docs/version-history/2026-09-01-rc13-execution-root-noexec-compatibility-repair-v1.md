# RC13_EXECUTION_ROOT_NOEXEC_COMPATIBILITY_REPAIR_V1

## Metadata

- Version ID: `RC13_EXECUTION_ROOT_NOEXEC_COMPATIBILITY_REPAIR_V1`
- Date: `2026-09-01`
- Status: `READY_FOR_DRAFT_PR`
- Baseline commit: `cce5b3b669b299751e6a96e10be396b30b55b802`
- Modules: execution-root contract, package entry dispatch, kernel noexec testing, package/runtime closure

## Objective and baseline

Repair the V7 pre-backup failure without production access. V7 ended `BLOCKED_SAFE_BEFORE_CUTOVER`; production remained RC11 and the exact uploaded V7 directory was removed. Its evidence remains read-only. The v3 package is superseded once this repair merges.

## Root cause and change

V7 correctly preserved file mode `0755`, but extracted the entire package beneath `/run`, whose tmpfs is `noexec`. The kernel denied the capacity entry before wrapper telemetry or SQL. All 36 executable v3 objects were affected by the same placement defect.

This version creates a fixed root-owned exec-capable package root below `/opt/marketclaw/execution-packages/<package-sha>` and a separate root-owned mode-0700 `/run/marketclaw-rc13-<window>` state root that is expected to remain `noexec`. The contract rejects wrong mount flags, ownership, ordinary-user writability, symlinks, traversal, executable state files and archive/extracted-tree drift. A single dispatcher resolves and directly executes sealed entries from the verified package tree while binding transient output paths to the exact state root.

No remount, chmod bypass, interpreter bypass, eval, onsite script copy or production edit is used.

## Tests and conclusion

Windows runs structural and fault-model tests but explicitly reports that it cannot prove Linux kernel mount behavior. Linux CI performs a real `tmpfs noexec` mount under `/run`, proves a state-root executable is rejected, runs the capacity entry from the exec root while evidence is written to noexec state, and injects exec-root noexec, writable, wrong-owner, symlink, traversal and state-root exec failures. Existing capacity telemetry, wrapper, Fixture, package, Authority, shared-host, observation and rollback tests remain required.

The operations-only branch may merge only after all local and remote gates pass. After merge, two detached-main builds must match byte-for-byte. No production or V8 window is authorized by this record.

## Risks and rollback

The future V8 operator must create the exact two roots before any package entry and must never extract scripts to `/run`. Any root or attestation mismatch blocks before backup. Before merge, rollback is closing the PR; after merge, revert the operations-only commit. Application commit, image, Schema and production remain unchanged.

## Related Versions

- `RC13_DATABASE_CAPACITY_QUERY_QUOTING_REPAIR_V1`
  - Relationship: immediate predecessor and first entry exposed by noexec.
  - Reason: preserves fixed stdin SQL, `ON_ERROR_STOP`, telemetry and zero later-stage calls.
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
  - Relationship: archive mode/owner and explicit execution contract.
  - Reason: extends archive validity with a verified exec-capable extraction root.
- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`
  - Relationship: observable wrapper and cleanup baseline.
  - Reason: state remains atomic/redacted under `/run`, while code cannot live there.
- `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`
  - Relationship: deterministic package and fail-closed identity baseline.
  - Reason: both archive and extracted tree must match the same embedded identities.
- `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`
  - Relationship: Fixture and runtime dependency closure.
  - Reason: Fixture runner and all runtime inputs must resolve from the sealed exec root.
- `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`
  - Relationship: current Release Manifest Authority.
  - Reason: root separation cannot replace or weaken the nine sealed external identities.
- `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`
  - Relationship: child status propagation.
  - Reason: dispatcher and child failure must remain exact and cannot authorize later stages.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: snapshot/backup/deploy/rollback production entry set.
  - Reason: all topology-bound entries move as immutable programs without changing topology semantics.
- `RC13_HAIRPIN_OBSERVATION_GATE_V1`
  - Relationship: observation and automatic rollback entries.
  - Reason: root repair must preserve the fixed observation and rollback decisions.
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - Relationship: authentication, tenant and rollback safety.
  - Reason: dispatch/root changes cannot weaken commercial or rollback gates.

## Historical records actually read and impact

Recent records read: `RC13_DATABASE_CAPACITY_QUERY_QUOTING_REPAIR_V1`, `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`, and `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`. Direct records followed: `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`, `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`, `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`, `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`, `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`, `RC13_HAIRPIN_OBSERVATION_GATE_V1`, and `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`. They fixed package/application identity separation, archive integrity, per-command evidence, cleanup scope, child-exit propagation, topology/observation/rollback semantics and the prohibition on resuming a blocked window.

## Index update

- `docs/version-history/INDEX.md` updated: true
