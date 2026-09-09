# TOPOLOGY_RECOVERY_CHAIN_V1

- Date: 2026-09-09.
- Status: RECOVERY_LOCAL_VALIDATED_SECURITY_PATCH_PENDING; independent recovery commit ready; no push.
- Baseline: PR40 `ec578a8e9c6d1a21254806e12e01525a4e806ef1`, base
  `c773cf7428fccd246103bb00cce76d776b251de7`.
- Modules: existing observation, rollback and atomic topology operation chain.
- Objective: recover a rejected live upstream using a verified pre-cutover
  snapshot without weakening the normal gate or changing any product behavior.

## Cause and change

The previous normal gate exited before observation could decide ROLLBACK and
before either recovery entry could restore the upstream. A regression was added
first and failed on the unchanged baseline: a duplicate initial/candidate target
reported upstream identity mismatch, with no observation decision.

The complete normal source, port, phase and exact upstream checks remain. Only a
typed invalid-upstream result (42), after all immutable sources and context have
passed, enters recovery. Unknown command, source and context failures stop.
Observation validates its input and explicitly emits ROLLBACK for this typed
failure. It must not continue observation when that decision is absent.

The existing pre-cutover backup now records a snapshot manifest after the live
normal gate and original container/image/storage checks. Its identifier and SHA256
are emitted for the controlled deployment context to pin independently. Recovery
requires that identifier and digest; it never discovers or trusts the latest file.
The source is confined to the existing evidence root and exact generated snapshot
layout. Metadata binds root, original source paths, all four port roles, original
containers, image and storage. Snapshot and live immutable source bytes, literal
loopback target, and expected rollback port must match. Symlinks, hardlinks, path
escape, source changes, absent and altered snapshots fail closed.

Recovery saves the bad upstream in a separate exclusive evidence directory,
validates the trusted snapshot and original running object, prepares an exclusive
file beside the active upstream, atomically replaces it, tests and reloads Nginx,
checks rollback health and reruns the unchanged normal gate for post-rollback.
Every failed step returns nonzero with its stage. No failed state is reported as
complete, no evidence is deleted, and observation exits 2 even after successful
recovery so the deployment cannot continue. Healthy-topology rollback retains its
existing behavior. Ports remain supplied by context, not permanent constants.

## Validation

On 2026-09-09, the final recovery source passed 13 positive and 15 negative
real-shell cases. The double target produced an explicit ROLLBACK decision,
verified the independently pinned snapshot, atomically restored the sole original
target, called the configuration test, reload and health check, and passed the
strict post-rollback gate. Observation returned 2 to prevent further deployment.
Every negative returned a nonzero result with its failure stage, no false success
and an unchanged trusted source. This includes missing/hash/source/path/symlink,
double-target/address/port, replace/test/reload/health/final-gate, missing decision
and unknown-tool failures. Original failure and final result were audited.

The unchanged baseline was separately exercised with the same final regression:
it failed as expected because no ROLLBACK decision was emitted. The evidence is
../.tmp/pr40-final-20260909-0730/old-regression.log. No product behavior is changed.

The named topology suite passed 23 positive, 53 negative-contract and 378 negative
entry checks. Actual shell state transitions passed before deployment (3212),
candidate started but inactive (3212), after cutover (3213), and after rollback
(3212). Alternate independently supplied ports also passed. Stable and RC parameter
paths and backup/deploy/snapshot/rollback/observe dry-runs passed.
Rollback-package passed. Final-package execution contract passed Windows static
checks; Linux extraction remains explicitly CI_REQUIRED.

Typecheck, stable-parameter production build, scope guard, scope-guard regression,
and secret scans of the 13 repair files and PR-reachable history passed. The
previous 24 local CI checks and serial RC5 holdout also passed on these unchanged
repair sources; their logs remain in ../.tmp/pr40-final-20260909-0730.
Current direct-test logs are in ../.tmp/pr40-security-closeout-20260909-0748.
The extra pre-security full shared-host run was deliberately stopped after all
required direct recovery checks had passed, during the unchanged fixture-wrapper
test. It is NOT a full-gate pass. The complete gate must run after the separately
authorized security upgrade, together with the complete regression and exact-Head CI.

LOCAL_DOCKER_BUILD=NOT_RUN_DUE_TO_CONFIRMED_LOCAL_TLS_FAILURE. The two previous
build attempts failed on official dependency downloads (TLS and ECONNRESET).
No third attempt or TLS/Dockerfile workaround was made. The user explicitly moved
Docker build verification to the final PR Head's GitHub CI; it remains pending.

An independent audit of the original PR Head's package.json and lockfile, without
these 13 changes, reproduced Critical 1 / High 1 / Moderate 0 / Low 0 (exit 1):
Next.js 16.3.1 and sharp 0.35.3. Both dependency files match the original Head.
These advisories therefore predate the recovery repair. The earlier zero-finding
audit is historical, not current release approval. A separate authorized commit
must pin Next.js 16.3.3 and sharp 0.35.4 and return Critical/High to zero before
push, merge or release. No advisory is ignored or downgraded.

Tests use local synthetic fixtures and explicit host-command doubles while
executing the checked-in shell and Node call chain. These results are not production
or browser business acceptance. Temporary resources and original evidence remain.

## Related Versions and originals actually read

- `DYNAMIC_TOPOLOGY_STATE_CONTRACT_V1` (recent): preserve explicit stage/role/port
  identity and successful four-state transitions; add recovery from illegal state.
- `STRICT_NAMED_TOPOLOGY_GATE_V1` (recent): retain complete vhost/include byte
  identities, source paths and rejection of inline fallback.
- `STABLE_RELEASE_TAG_COMPATIBILITY_V1` (recent): retain stable/RC parsing and
  fixed release/digest/revision checks; no release objects are created.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1` (historical): reuse the original verified
  container/image/storage target and the existing atomic operation entry.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1` (historical): preserve release identity
  and migration-set protection; do not add database changes.
- `RC13_HAIRPIN_OBSERVATION_GATE_V1` (historical): preserve one diagnostic recheck
  and all existing immediate-failure decisions; unknown failures are not classified
  as a safe topology recovery.

Global/repository discipline and the rebuild charter were fully read. No global
discipline, product, migration, dependency or workflow is changed.

## Limits, risk and stop condition

Recovery of altered immutable vhost/includes is deliberately not authorized by
this change: it fails at the source boundary. Loss of the independently recorded
snapshot digest also fails closed. The deployment operator must retain the
pre-cutover identifier and digest before proceeding with acceptance. Test outputs
are local and synthetic; production remains untouched. This recovery-only commit
is insufficient for merge or release. The current task separately authorizes the
exact security patch, final local and CI validation, and only then controlled
release and deployment. No automatic merge is enabled. Existing temporary resources
are retained until the authorized post-acceptance cleanup stage.

## Recovery commit scope

The complete post-security local gate subsequently reached the archive provenance
regression and exposed an additional packaging issue in the new recovery helper:
Git for Windows tar inferred mode 0755 from its shebang even after the existing
normalizer requested 0644. The unchanged manifest correctly required 0644, so the
cleanup-failure injection stopped early at VERIFY_ARCHIVE instead of FINAL_CLEANUP.
A two-file archive probe reproduced 0755 with the shebang and 0644 without it.
Every checked-in caller already invokes this helper through explicit `node`.
Removing only the unused shebang therefore preserves behavior and the established
regular-file package contract; the runtime hash is regenerated. No mode assertion,
normalizer, validator, topology rule or recovery trust check is relaxed.

The original thirteen-file recovery commit remains unchanged. This one-line
packaging correction and its hash/documentation must use a separate ordinary
follow-up commit, keeping the security dependency commit independent and avoiding
history rewriting. Package provenance and the full gate must pass before push.
Both now pass: the unchanged package regression covers 19 injected failures,
successful execution, deterministic archives and clean-room verification; the
complete post-security shared-host gate exits 0 after the mode correction. Its
named topology, four-state transitions and real shell recovery chain all pass.

Additional original records read for this follow-up:
- `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`: archive headers, manifest modes,
  hashes and cleanup-stage assertions must remain exact and fail closed.
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`: nested operations use explicit
  interpreters and must not depend on accidentally preserved execute bits.
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`: Windows/archive
  compatibility must not change application or recovery security semantics.

- `deployment/shared-host/README.md`
- `deployment/shared-host/RUNTIME_DEPENDENCY_LOCK.properties`
- `deployment/shared-host/scripts/nginx-atomic.sh`
- `deployment/shared-host/scripts/observe.sh`
- `deployment/shared-host/scripts/rollback.sh`
- `deployment/shared-host/tools/nginx-upstream-transform.js`
- `deployment/shared-host/tools/observation-decision.js`
- `docs/version-history/INDEX.md`
- `scripts/rc8-shared-host-gate.js`
- `scripts/scope-guard.js`
- `deployment/shared-host/tests/topology-recovery-chain.test.js`
- `deployment/shared-host/tools/nginx-recovery.js`
- `docs/version-history/2026-09-09-topology-recovery-chain-v1.md`
