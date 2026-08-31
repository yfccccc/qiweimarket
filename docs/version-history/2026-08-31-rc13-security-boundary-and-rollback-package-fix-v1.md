# RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1

## Metadata

- Version ID: `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
- Date: `2026-08-31`
- Status: `BLOCKED_SAFE`
- Modules: shared-host security acceptance, rollback/observation wrappers, LF package regression tests
- Baseline commit/tag/release: `03d4c78c2b0f3777be8783ded4a3e893176bf8d3` / immutable `v1.0.0-rc13`
- Result commit/PR/release: `PENDING — operations-only PR; no application image or release change`

## Objective

Identify the exact cause of the post-cutover `SECURITY_BOUNDARY_FAILURE`, preserve fail-closed application security rules, and remove rollback package dependence on nested shell execute bits. No production switch, application change, image rebuild, Tag, Release, schema or migration change is allowed.

## Baseline Before Change

- Production was safely restored to RC11 `127.0.0.1:3212`; RC9 remained at `3210`; healthy RC13 remained dark at `3213`; all restart counts were zero.
- The old post-cutover sampler collapsed any full-gate nonzero exit into five unrelated false security signals and discarded the exact sub-assertion output.
- The live gate expected public `/admin` to return 200 with a MarketClaw Session, while the reviewed shared Nginx vhost intentionally challenged that path with server-level Basic Auth before RC13.
- The LF rollback package lost the nested atomic script execute bit, and the wrapper invoked it directly.

## Changes

- Add a canonical one-shot security-boundary harness with exact assertion metadata for roles, Origin/no-Origin, tenant isolation, Fixture rejection, manual-send boundary and edge reachability.
- Treat public `/admin` 401 Basic challenge as expected edge protection, never as an application tenant/Fixture/manual-send failure.
- Invoke rollback wrapper layers explicitly through `sh`.
- Pin rollback to RC11@3212 and make already-restored rollback a health-only no-op.
- Add CRLF-to-LF package, extraction, missing nested execute bit, idempotence, fixed-target and failure-propagation tests.
- Add root-cause and rollback evidence documents; update the exact scope-guard file list without directory or wildcard authorization.

## Experiments, Tests, and Performance Results

- Historical fixed candidate gate on the immutable RC13 image: all application security boundaries PASS.
- New single synthetic candidate attempt: ADMIN/SALES login 200; later loopback requests were invalidated by the HTTP URL plus production Host/Secure Cookie combination and were not retried. Cleanup remaining 0; non-synthetic fingerprint unchanged.
- Fixed-SNI public `/admin`: 401 with Basic challenge; reached shared edge, did not reach RC13.
- `node deployment/shared-host/tests/security-boundary-acceptance.test.js`: PASS; every modeled path is called at most once.
- `node deployment/shared-host/tests/rollback-package.test.js`: PASS.
- `npm run test:rc8-shared-host`: PASS after including both new regressions.
- Full local gates and remote PR checks: `PENDING`.

## Success or Failure Analysis

The security decision was a harness false positive because the immutable application boundary suite passed directly, the failing public page was deterministically intercepted by intentional Basic Auth, and there was no database or external side effect. The old sampler manufactured unrelated false signals after the shell exited. The wrapper failed independently because it relied on a nested execute bit not guaranteed by the Windows-to-LF packaging path.

## Current Conclusion

Root cause is `TEST_HARNESS_FALSE_POSITIVE`. The application remains unchanged. The operations fixes must pass full CI, security, tenant and Release Gates in an operations-only PR, but this task remains `BLOCKED_SAFE`: the single live candidate matrix used an invalid Host/Secure-Cookie combination, and the one-request-per-path rule prohibits rerunning it here. Even a fully green PR does not authorize a cutover; a separately authorized future task must run the corrected one-shot candidate matrix.

## Known Risks and Open Items

- The production access log remains stale and cannot provide original per-request timestamps; the decision uses immutable direct-gate evidence plus deterministic edge configuration and fixed-SNI reproduction.
- The invalid new loopback Host/Cookie paths are retained as evidence and are not represented as application failures or PASS results.
- PR, remote CI, Release Gate and final manifest remain pending.
- Corrected live RC13 security matrix remains not run because this task consumed its single path attempts; this is the blocking condition.

## Rollback Conditions and Procedure

If any local or remote gate fails, keep production on RC11 and do not merge or cut over. The code rollback is to close/revert the operations-only PR. No database or application image rollback is needed.

## Related Versions

- `RC13_HAIRPIN_OBSERVATION_GATE_V1`
  - Relationship: same observation decision and immediate security rollback path.
  - Reason: hairpin tolerance must not weaken security fail-closed behavior, while exact sub-assertion evidence must replace synthetic aggregate signals.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: same sealed RC11/RC9/RC13 ports and atomic rollback implementation.
  - Reason: the fix must retain RC11@3212 as the only rollback target and leave other vhosts and the dark slot untouched.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
  - Relationship: same immutable RC13 identity and deployment gates.
  - Reason: the application image, Tag, Release, revision and migrations cannot change.
- `COMMERCIAL_READINESS_SPRINT_V1`
  - Relationship: source of tenant, Fixture, deduplication and manual-send security contracts.
  - Reason: a harness correction may not loosen these application boundaries or automate a real WeCom send.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`
  - Relationship: immutable RC13 image security baseline.
  - Reason: this task cannot rebuild the image to repair an operations-only failure.

## Historical Records Actually Read

### Recent Versions

- `RC13_HAIRPIN_OBSERVATION_GATE_V1`: restored the deterministic multi-path decision and non-retryable security rollback rule.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`: restored the sealed 3212/3210/3213 topology and verified rollback contract.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`: restored immutable release identity and dynamic migration gates.

### Relevant Historical Versions Followed

- `COMMERCIAL_READINESS_SPRINT_V1`: confirmed exact tenant, Fixture and manual-send semantics.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`: confirmed RC13 image immutability and security gates.
- `VERSION_CONTEXT_GOVERNANCE_V1`: required this original record, Related Versions and index update.

## Historical Context Impact on Decisions

- The observation record kept genuine security failures immediate and non-retryable; only evidence attribution changed.
- The topology record fixed rollback to RC11@3212 and required no effect on RC9 or other vhosts.
- The deployment and container records prohibited application/image/Tag/Release changes.
- The commercial record required exact tenant, Fixture and manual-send tests and forbade real automated sending.
- Governance required honest retention of the invalid loopback reproduction rather than rewriting it as PASS.

## Evidence

- `docs/operations/SECURITY_BOUNDARY_ROOT_CAUSE.md`
- `docs/operations/ROLLBACK_PACKAGE_FIX_EVIDENCE.md`
- Repository-external synthetic cleanup and non-synthetic fingerprint files.

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
