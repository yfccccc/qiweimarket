# RC13_DATABASE_CAPACITY_QUERY_QUOTING_REPAIR_V1

## Metadata

- Version ID: `RC13_DATABASE_CAPACITY_QUERY_QUOTING_REPAIR_V1`
- Date: `2026-09-01`
- Status: `READY_FOR_DRAFT_PR`
- Baseline commit: `c7d12f2bc2a03a1dc31f5402d4437a3f7aa29e62`
- Modules: shared-host database capacity precondition, observable command evidence, deterministic package/runtime closure

## Objective and baseline

Repair the V6 pre-snapshot read-only capacity query without accessing production. V6 ended `BLOCKED_SAFE_BEFORE_CUTOVER`, production remained RC11, and the uploaded V6 directory was removed. Its evidence remains read-only.

## Root cause and change

V6 dynamically nested SQL through PowerShell, SSH, remote Bash, container `sh -c`, and `psql -c`. SQL quotes were changed before PostgreSQL parsing. The repository had no sealed capacity-query entry, so the failed orchestration also lacked a fixed command ID, source line and persisted redacted stderr hash.

This version adds a fixed package SQL file and a Bash outer entry that sends those bytes over stdin to a fixed `psql -X -qAt -v ON_ERROR_STOP=1` invocation. The SQL uses `BEGIN READ ONLY`. No `eval` or dynamic SQL string exists. Child exits propagate exactly; empty/non-numeric output fails; atomic JSON records include stage, command, label, line, exit, pipeline status, redacted stderr path and SHA-256. The entry cannot call later production stages.

## Tests and conclusion

The isolated suite covers success, byte-exact quote/backslash/dollar transport, missing psql, connection failure, SQL failure, empty/non-numeric output, simulated sensitive stderr, exact telemetry and zero later-stage calls. Full repository/package/clean-room and remote gates remain required before merge and post-merge package generation. No production, upload, credential, candidate, login or cutover action is authorized.

## Risks and rollback

The future production window must call this sealed entry rather than reconstructing SQL. Any missing/non-numeric result or child failure blocks before snapshot/backup. Before merge, rollback is closing the PR; after merge, revert the operations-only commit. The application commit, image, schema and production are unchanged.

## Related Versions

- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`
  - Relationship: same per-command observability and redaction contract.
  - Reason: fixes the missing telemetry class prospectively without rewriting V6 evidence.
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
  - Relationship: same explicit interpreter and immutable archive contract.
  - Reason: the SQL and wrapper must be present, hashed, mode-normalized and callable after extraction.
- `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`
  - Relationship: same child-exit propagation rule.
  - Reason: a database child nonzero cannot become outer PASS or allow a later stage.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: direct source of the pre-snapshot capacity gate.
  - Reason: the query remains a fresh production fact and cannot authorize a window locally.
- `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`
  - Relationship: deterministic package and fail-closed builder baseline.
  - Reason: post-merge builds must embed the new wrapper commit while preserving application identity.
- `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`
  - Relationship: runtime dependency closure and clean-room baseline.
  - Reason: the new SQL, wrapper and environment names must be fully classified.
- `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`
  - Relationship: current package identity authority.
  - Reason: Release Manifest Authority and nine external identity objects remain unchanged and reverified.

## Historical records actually read and impact

Recent records read: `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`, `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`, and `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`. Direct records followed: `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`, `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`, `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`, `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`, and `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`. They required immutable application identity, explicit interpreters, byte-stable packages, fixed command telemetry, exact child exits, no production access, and no weakening of security/rollback/observation gates.

## Index update

- `docs/version-history/INDEX.md` updated: true
