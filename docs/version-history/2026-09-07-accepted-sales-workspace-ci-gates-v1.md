# ACCEPTED_SALES_WORKSPACE_CI_GATES_V1

## Metadata

- Version ID: `ACCEPTED_SALES_WORKSPACE_CI_GATES_V1`
- Date: 2026-09-07
- Status: `IN_VERIFICATION`
- Modules: Fast Sales acceptance contract, RC9 protected-scope gate, Draft PR #38 CI
- Baseline: accepted candidate `b6e66ff2284084cad2e583399ba4cea33c4817a5` on fixed main `aaabe7dc6b7ae794aba38fae922fd7f3c4e883d8`

## Objective and boundary

Repair the three failed checks on Draft PR #38 without changing product runtime code.
The Fast Sales acceptance must follow the current customer-facing safety contract, and
the RC9 protected-scope gate must recognize the exact accepted candidate while still
failing closed for every unlisted file. The Release Gate receives no separate bypass;
it must recover only by running the corrected shared-host gate.

No page, API, generation logic, database model, migration, dependency, lockfile,
deployment asset or production configuration changes in this version. The accepted
candidate is not amended. No merge, Tag, Release, server access or deployment is part
of this work.

## Changes

- `scripts/fast-sales-mode-acceptance.js` keeps all scenarios and the optional Fast
  Sales provider/guard coverage. The deferral fixture explicitly says “下个月再联系”; the
  reply may repeat that time but does not have to copy it word for word. The contract
  now requires relevance to the current issue, facts grounded in the customer input,
  no new concrete time, no unsupported result commitment, direct customer address and
  no internal-analysis wording.
- The same test records that Fast Sales is an optional path gated by validated V3 mode;
  the accepted V2 frontend runtime does not execute it.
- `scripts/rc8-shared-host-gate.js` keeps the RC9 cumulative protected-scope purpose.
  It adds only 21 exact protected runtime paths from the accepted candidate and an
  exact list of all 63 accepted candidate paths relative to the fixed main baseline.
  Three exact CI-governance files are separate from the accepted product list.
- The gate explicitly rejects environment/credential files, database and PGDATA
  artifacts, logs, screenshots, acceptance artifacts, build output, lockfiles, new
  migrations, deployment files, workflow changes and Dockerfile changes in this
  candidate increment.
- A real temporary untracked file under `app/` proves both protected and full candidate
  allowlists fail. The probe is removed in `finally`, then both positive checks run
  again to prove cleanup.

## Verification

Local Fast Sales, shared-host positive/negative scope, Release Gate-equivalent shared
host invocation, governance regressions, typecheck, production build and secret scan
must pass before the single follow-up commit is pushed. The new GitHub Actions run is
pending at record creation and remains the authority for Draft PR readiness.

## Current conclusion, risk and rollback

The original failures were governance drift: one old sentence-level assertion and one
RC9 cumulative exact-file list had not been aligned to the accepted product candidate.
Release Gate called the same RC8 shared-host script and therefore needs no independent
change. Until the new CI run passes, Draft PR #38 remains blocked and Draft.

Rollback is the single follow-up governance commit. Because product runtime and data
are untouched, no application or database rollback is required. Any new CI failure is
diagnosed read-only; this task does not authorize another patch.

## Related Versions and originals actually read

### Recent versions

- `MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1`
  - Relationship: exact accepted product candidate whose runtime behavior must remain unchanged.
  - Impact: tests follow the accepted V2 response, manual copy/send and tenant boundaries.
- `CONTENT_SUPPLY_TO_MARKETCLAW_NONPROD_INTEGRATION_V1`
  - Relationship: same RC8 exact-scope governance.
  - Impact: retain explicit file lists, no wildcard authorization, and negative failure semantics.
- `RC13_LEGACY_POOL_CAPACITY_GOVERNANCE_V1`
  - Relationship: same shared-host release governance boundary.
  - Impact: do not touch server topology, migrations, pool policy or production state.

### Directly related history

- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`
  - Relationship: precedent for adding a single exact protected path to the RC8 gate.
  - Impact: preserve the RC9 baseline, full-name allowlisting and real unauthorized-file probes.
- `COMMERCIAL_READINESS_SPRINT_V1`
  - Relationship: established customer-facing, tenant and manual-send contracts.
  - Impact: correct stale tests without changing accepted runtime behavior.
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - Relationship: records the same ten GitHub checks and fail-closed shared-host gate.
  - Impact: require natural CI execution and keep the PR Draft until every check passes.

The project `AGENTS.md`, clean-rebuild charter and RC9 shared-host runbook were also
read. RC9 has no standardized original version record; its immutable security scope
and shared-host purpose were cross-checked from the runbook, fixed tag and current gate.

## Index update

- `docs/version-history/INDEX.md` updated: `true`
