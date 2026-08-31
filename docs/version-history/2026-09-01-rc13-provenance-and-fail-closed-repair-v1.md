# RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1

## Metadata

- Version ID: `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`
- Date: `2026-09-01`
- Status: `READY_FOR_DRAFT_PR`
- Modules: application identity authority, package provenance, deterministic archive, fail-closed builder, archive validator, fault injection
- Baseline commit: `7aa426eca1cf1b74f1a967fc94f6003703bd02a4`
- Result commit/PR/package: pending operations-only Draft PR; post-merge package required

## Objective

Replace the stale RC13 application commit and unverifiable package-source claims with one machine authority, embedded provenance and a fail-closed deterministic package pipeline. Stop after offline post-merge package verification without server or production access.

## Baseline Before Change

- PR #26 was merged at `7aa426eca1cf1b74f1a967fc94f6003703bd02a4`.
- The requested application commit `5f887a2dca2f3e9e4f1a8eb2f28f7996ebfedd0a` was not present in remote refs and conflicted with the immutable RC13 release chain.
- The quarantined package SHA-256 `197528e9438966911e024a55da6d56f922cffe103a2a36a3fa623e244f48e602` contained no verifiable merge commit.
- A repository-external verifier printed the former PR head from a hard-coded string, and the old builder could print PASS after command/path errors.
- The blocked window ended before any server, production, credential, candidate or traffic action.

## Changes

- Add a machine-readable RC13 authority fixed by live Tag, GitHub Release, Release Manifest and GHCR OCI comparison.
- Explicitly record `stale_application_commit_rejected=5f887a2dca2f3e9e4f1a8eb2f28f7996ebfedd0a` without changing old records, the Tag, Release or image.
- Generate and embed package provenance with distinct wrapper and application commits, source ref, image identity, source epoch, file count and canonical manifest hash.
- Require production builds to use a clean detached `origin/main` commit obtained dynamically from Git.
- Add an archive-content validator with expected/actual identity output and no hard-coded PR head.
- Make tar/gzip deterministic and make every builder/child/cleanup/rename failure nonzero with no final package.
- Add an exit-preserving PowerShell controller and 18-case isolated fault injection.

## Tests and Evidence

- Live identity comparison: Tag/Release/OCI/Release Manifest full commit match; Registry digest match; platform `linux/amd64`; non-root user contract PASS.
- Fault injection: 18 PASS, 0 FAIL.
- Successful isolated build: PASS.
- Independent deterministic double build: identical package and manifest hashes.
- Provenance embedded and independently read from archive: PASS.
- Production/server access, credentials, upload, candidate start, traffic switch and WeCom: false/not performed.
- Full local gates, Draft PR checks, merge and post-merge main package: pending at record creation.

## Current Conclusion

The implementation is locally eligible for a new operations-only Draft PR. It is not a production authorization. Final `READY_FOR_NEW_CHANGE_WINDOW` requires all remote checks, merge-commit, a fresh detached worktree at merged `origin/main`, two identical builds and final offline verification.

## Risks, Open Items, and Rollback

- If any live identity source later differs, identity verdict becomes `BLOCKED_SAFE`; no source may be chosen manually.
- If the PR head changes, checks are pending/failed, scope expands, or post-merge builds differ, do not merge/use the package.
- The canonical manifest hash deliberately normalizes only the provenance entry's SHA-256 field to break the otherwise circular provenance/manifest hash dependency; all other bytes remain covered and the external manifest retains the actual provenance SHA-256.
- Code rollback is a revert of the operations-only merge. No application, schema, image, release or production rollback is involved.

## Related Versions

- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`
  - Relationship: direct predecessor and PR #26 source.
  - Reason: preserves per-command telemetry, redaction and fixture fail-closed behavior while correcting package provenance.
- `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`
  - Relationship: same child-exit propagation rule.
  - Reason: an inner FAIL or nonzero child cannot be wrapped as outer PASS.
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
  - Relationship: same cross-platform archive and explicit-interpreter contract.
  - Reason: deterministic modes and complete archive verification extend its package guarantees.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
  - Relationship: source of Release Tag, digest and full Git revision triple binding.
  - Reason: wrapper and application commits must remain distinct, complete and fail closed.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`
  - Relationship: source of immutable RC13 image and non-root runtime contract.
  - Reason: this repair verifies but never rebuilds or modifies the application image.
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - Relationship: historical package failure and fixed application security semantics.
  - Reason: packaging repairs cannot weaken authentication, tenant or rollback gates.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: Sealed Change Authority and production topology predecessor.
  - Reason: this local repair creates no production authority and leaves the blocked window closed.
- `VERSION_CONTEXT_GOVERNANCE_V1`
  - Relationship: mandatory history retrieval and correction-record governance.
  - Reason: stale conclusions are rejected here without rewriting old history.

## Historical Records Actually Read and Impact

Recent records: `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`, `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`, and `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`.

Direct Related Versions followed: `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`, `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`, `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`, `RC13_CONTAINER_SECURITY_REMEDIATION_V1`, plus the prior repository-external `BLOCKED_SAFE` report.

They required distinct immutable application/wrapper identities, explicit interpreter and child status propagation, deterministic cross-platform modes, no image/Tag/Release change, no production action, preservation of the quarantined package, and a new correction record instead of historical rewriting.

## Index Update

- `docs/version-history/INDEX.md` updated: true
