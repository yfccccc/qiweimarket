# RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1

## Metadata

- Version ID: `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`
- Date: `2026-08-31`
- Status: `READY_FOR_DRAFT_PR`
- Modules: RC13 fixture-stage wrapper, atomic command evidence, stderr redaction, fault injection, final package contract
- Baseline commit: `f15013601fe941d05761b8a71a6dee6f1a6706ff`
- Result commit/PR/package: independent branch and Draft PR; immutable post-commit package generated after validation

## Objective

Forensically bound the unresolved fixture-staging failure from window `20260831T215200+0800`, replace the unobservable window-local bridge with a repository-owned fail-closed wrapper, prove every fixture-stage and cleanup boundary under injection, and stop without production access or deployment.

## Baseline Before Change

- Production evidence remained RC11@3212 with RC9/PostgreSQL healthy, cutover/rollback counts 0, synthetic residue 0, and sensitive-value scan 0.
- The last proven machine stage was the pre-credential non-synthetic fingerprint; fixture staging had no started/completed command record.
- The outer bridge discarded exact child exit/line/stderr, and the EXIT cleanup discarded its own outcomes.
- The failed window is closed and may not be resumed; its backup may not be presented as fresh in another window.

## Changes

- Add fixed stage/command identifiers for 14 fixture-stage actions and four cleanup actions.
- Atomically persist STARTED and completed JSON records with time, script/line, exit/pipeline statuses, redacted stderr path, and stderr hash.
- Add ERR/EXIT/signal failure recording without `BASH_COMMAND` or raw command persistence.
- Redact exact synthetic secret values and sensitive diagnostic classes before stderr persistence.
- Move mutation-attempt markers before Basic Auth replacement and fixture setup so cleanup cannot miss a successful mutation followed by a marker failure.
- Run every cleanup action even after another cleanup failure and record each outcome.
- Keep cutover entirely outside the wrapper; failure cannot switch or retry switching.
- Add exhaustive isolated fault injection, package caller metadata, call graph, README contract, and forensic report.
- Make final-package mode normalization cross-platform deterministic by assigning 0755 to every `.sh` archive member while retaining explicit interpreter invocation and no execute-bit dependency.

## Tests and Evidence

- Old manifest reconciliation: 21/21 retained manifest entries match SHA-256.
- Forensic classification: `ROOT_CAUSE_BOUNDED_TO_36_COMMANDS`; no single command is guessed.
- Primary command injection: 14/14 PASS.
- Cleanup command injection: 4/4 PASS.
- Required failure classes: command missing, copy, permission, JSON/config, network, child nonzero, secret-bearing stderr, cleanup failure — PASS.
- Successful isolated staging and explicit cleanup: PASS.
- Sensitive-value scan: 0.
- Later-stage and cutover sentinel checks: 0 executions.
- Full repository/package gates and Draft PR checks: recorded in task delivery evidence; no production execution is part of this version.

## Current Conclusion

The old root cause is bounded, not confirmed. The prospective wrapper removes the missing-telemetry class for the fixture stage and is locally eligible for a Draft PR and immutable package. This status does not authorize merge, deployment, candidate start, login, cutover, observation, or message sending.

## Risks, Open Items, and Rollback

- A new production window must generate a new run ID, backup, isolated restore, and credentials and must repeat all hard gates through minute zero and 30 minutes.
- Exact server paths, candidate identity, empty port, and topology must be revalidated in that future window.
- Any sensitive scan hit, incomplete cleanup, package/commit mismatch, or remote gate failure keeps the result `BLOCKED_SAFE`.
- Code rollback is closing/reverting the unmerged operations-only PR. There is no application, image, schema, database, or production rollback in this task.

## Related Versions

- `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`
  - Relationship: direct predecessor for outer-runner state propagation.
  - Reason: exact child status, internal FAIL rejection, and no hard-coded outer PASS are retained and extended per command.
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
  - Relationship: same immutable archive and explicit interpreter contract.
  - Reason: the new entries use explicit Bash and are included in caller/manifest metadata without execute-bit dependence.
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - Relationship: same Basic Auth, ADMIN/SALES, fixture, and cleanup boundaries.
  - Reason: edge Basic Auth remains distinct from application Session; SALES page/API semantics and zero-residue rules cannot be weakened.
- `RC13_HAIRPIN_OBSERVATION_GATE_V1`
  - Relationship: same minute-zero/30-minute fail-closed observation chain.
  - Reason: the wrapper cannot skip or reinterpret the future observation requirements.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: same RC11/RC9/RC13 fixed topology and atomic switch boundary.
  - Reason: this repair contains no switch and preserves RC11@3212 as the production baseline.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
  - Relationship: same immutable release and migration contract.
  - Reason: no application image, Tag, Release, schema, or migration changes are permitted.
- `COMMERCIAL_READINESS_SPRINT_V1`
  - Relationship: source of fixture isolation, role, tenant, deduplication, and manual-send rules.
  - Reason: the next window must re-prove those boundaries and cannot automate a real send.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`
  - Relationship: immutable RC13 image baseline.
  - Reason: an operations wrapper defect cannot be repaired by rebuilding the application image.
- `VERSION_CONTEXT_GOVERNANCE_V1`
  - Relationship: mandatory original-history and index governance.
  - Reason: this cross-file operations repair must retain the forensic limit, tests, risks, and actual history read.

## Historical Records Actually Read and Impact

Recent records read from fixed `origin/main@f150136...`: `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`, `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`, and `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`.

Direct Related Versions followed: `RC13_HAIRPIN_OBSERVATION_GATE_V1`, `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`, `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`, `COMMERCIAL_READINESS_SPRINT_V1`, `RC13_CONTAINER_SECURITY_REMEDIATION_V1`, and `VERSION_CONTEXT_GOVERNANCE_V1`.

They fixed the implementation decisions at: explicit interpreters and child exit propagation; Basic Auth/application-auth separation; ADMIN 200 and SALES management API 403 semantics; no weakening of fixture/tenant/manual-send gates; immutable image/release/migrations; RC11@3212 production topology; mandatory minute-zero and 30-minute observation in a new window; and honest retention of missing historical telemetry.

## Index Update

- `docs/version-history/INDEX.md` updated: true
