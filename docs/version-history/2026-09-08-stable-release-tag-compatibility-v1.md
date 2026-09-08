# STABLE_RELEASE_TAG_COMPATIBILITY_V1

- Date: 2026-09-08
- Status: LOCAL_PASS; PR CI pending at commit creation.
- Baseline: `605e5f5a543561d376938945ee3511a5709f5671`; remote main identical when checked.
- Scope: release validation and its existing governance tests only; product, schema,
  dependencies, workflows and production configuration are unchanged.

## Root cause and complete call chain

Release Image already accepts the stable tag and propagates it through exact tag
checkout, build arguments, OCI version/ref labels and release metadata. Build config
and runtime build identity accept it; offline manifest verification compares the
same tag, commit, digest and labels. None needs a change for stable releases.

The shared-host `common.sh` release contract was RC-only. `deploy.sh` calls it before
its dry-run or host actions; image identity verification calls it again. Health and
verification consume the derived identity. The existing RC8 governance script calls
the same functions and all operation entry points, so it is the regression entry.
Historical RC13 sealed manifests, immutable rollback identities and RC fixtures are
historical object identities, not version parsers; they remain unchanged.

## Minimal change

Allow exactly `vX.Y.Z` or the existing `vX.Y.Z-rcN` (positive N, no leading zero in N).
Reject control characters before line-oriented matching, plus arbitrary suffixes,
paths, whitespace and shell payloads. Preserve all full commit, digest, release-ID,
registry and OCI consistency checks. Derive `release_prerelease` from the
validated tag, overriding caller input: stable=false, RC=true. This is metadata for
the existing manual Release step, not an automatic Release creator. A future stable
GitHub Release must use prerelease=false; an RC Release must use prerelease=true.

The existing gate adds exactly the six necessary file paths to its cumulative
scope and independently checks changes against the accepted product baseline.
It retains the original runtime allowlist, artifact exclusions, negative scope
probe, migration checks, backup checks and rollback tests. No wildcard is added.
The existing generators refresh READONLY_QUERY_AUTHORITY.properties and
RUNTIME_DEPENDENCY_LOCK.properties because both bind the full common.sh hash.
Query SQL, query counts, lifecycle phases, generator code and fail-closed checks
are unchanged; stale hashes are not bypassed.

## Validation

The existing governance suite now covers stable and RC formats, derived prerelease
flags (including deliberately wrong input flags), the actual unchanged workflow
format expression, runtime identity, registry/OCI mismatch rejection, stable offline
manifest round-trip, and all existing operation dry-runs for both tag classes.
Twenty-two malformed tags include newline, carriage return, suffixes, path and
command-injection payloads. Tests use synthetic identities and never deploy.
Local validation: current shared-host governance suite PASS, including its original
fault-injection, query, rollback, fixture and provenance tests; scope guard and its
regressions PASS; build identity and commercial-readiness contracts PASS; typecheck
and production build with v1.0.0 PASS; Gitleaks redacted scan PASS (zero findings).
Windows sandbox/PATH, directory ownership and native tar issues were resolved only
in the test process environment. Linux-only kernel checks require the existing CI.
The unchanged historical RC7 suite expects a removed dedicated database service and
fails on this baseline; it is not the current CI gate and was not altered.
Latest PR Head CI remains required before review readiness.

## Related Versions and original records read

- `ACCEPTED_SALES_WORKSPACE_CI_GATES_V1`: preserve exact-scope governance and all tests.
- `MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1`: freeze the accepted product behavior.
- `CONTENT_SUPPLY_TO_MARKETCLAW_NONPROD_INTEGRATION_V1`: leave integration and migrations unchanged.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`: original source of the centralized RC-only
  contract; retain commit/digest/OCI and dynamic migration safety checks.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`: exact authorized scope precedent; preserve
  pinned images and security checks.
- `RC13_LEGACY_POOL_CAPACITY_GOVERNANCE_V1`, `RC13_PRISMA_CONNECTION_EXHAUSTION_REPAIR_V1`
  and `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1`: preserve capacity, rollback
  and database fixture contracts; no production acceptance is inferred here.

## Completion and rollback boundary

One ordinary repair commit and an unmerged PR are the deliverables. No tag, image,
Release, server connection or deployment is authorized in this round. Latest PR Head
must pass all CI before user review. Reverting the unmerged repair restores the old
validator; no database or production rollback is needed. Future release approval
must name the new SHA and must not claim it is the original accepted commit.
