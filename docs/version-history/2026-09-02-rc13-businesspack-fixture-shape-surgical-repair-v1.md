# RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1

## Metadata

- Version ID: `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1`
- Date: `2026-09-02`
- Status: `READY_FOR_PR`
- Modules: RC13 production-gate Fixture runner, BusinessPack compatibility shape, Fixture Authority, runtime dependency closure
- Baseline commit/package/window: `43b4183fce4b2b8eeee75d34b8ec6ac981d8642c` / V10 SHA-256 `968534452206a305917a50c7d06290d7c05131afbe3f43b7c28c21e6aed1b8ee` / `20260902T084046+0800`
- Result commit/PR/package: `PENDING`

## Objective

Determine the exact V10 `FIXTURE_013_SETUP_FIXTURE` database failure from original evidence and an isolated restore, then make the smallest forward repository repair that permits the existing synthetic production gate without changing an applied migration, weakening a constraint, directly altering production, resolving a migration artificially, or expanding product scope.

## Baseline and Exact Root Cause

V10 stopped before cutover with RC11 still active on port 3212. The original persisted stderr records PostgreSQL SQLSTATE `23514`, `column: None`, table `BusinessPack`, and constraint `BusinessPack_shape_guard_check` during `prisma.businessPack.create()`. The failing row had `configJson` populated while `projectId`, `revision`, `lifecycle`, and `contentHash` were null.

The restored V10 database contains all nine expected BusinessPack columns, the expected defaults, both shape constraints, both foreign keys, the primary key, and all six indexes. Its 10 `_prisma_migrations` rows are finished, not rolled back, and every checksum exactly matches the corresponding Git blob at the baseline commit. The RC13 image-generated BusinessPack model is identical to the repository model. The complete generated schema differs from the repository text only by Prisma formatting alignment and declaration ordering, not by fields, mappings, relations, or indexes.

`20260811143000_project_arena_sequence1_isolation_hardening` intentionally requires either:

- a compatibility row with `projectId`, `revision`, `lifecycle`, `configJson`, and `contentHash` all null; or
- a complete disabled Project Candidate with all five fields populated consistently.

The fixture created neither shape: it supplied only `configJson` on an enabled compatibility pack. An isolated transaction reproduced `23514` with `column=<none>` for that row, accepted the same row without `configJson`, and rolled back with zero residue. The root cause is therefore `FIXTURE_CREATED_PARTIAL_PROJECT_CANDIDATE_SHAPE`, not a missing column, migration checksum drift, Prisma Client drift, schema mapping error, or physical database corruption.

## Changes

- Remove the fixture-only `configJson` assignment from compatibility BusinessPack creation.
- Preserve the canonical fixture instance's window binding, synthetic marker, `example.invalid` identities, external-send prohibition, transactional setup/cleanup, exact ID inventory, and zero-residue checks.
- Make the existing fixture runner contract simulate `BusinessPack_shape_guard_check` and reject any fixture pack that populates one of the five Project Candidate fields.
- Assert both staged packs remain enabled compatibility rows with all five Project Candidate fields null.
- Regenerate Fixture Authority, external identity lock, and the existing runtime dependency lock; do not add a deployment gate or controller.
- Do not modify `prisma/schema.prisma` or any historical/new migration because the physical schema and applied migration checksums are correct.

## Tests and Results

- Original V10 stderr/command/wrapper evidence hash reconciliation: PASS.
- Deterministic V10 fixture instance regeneration: PASS; SHA-256 `8320b96eca84bb7f13d3f27a9e82e1f91a031053845f5ae98ab9f187e97ae646` matches production evidence.
- V10 isolated restore: PASS; 18 public tables.
- Migration Git-blob checksum versus `_prisma_migrations`: PASS, 10/10 exact.
- BusinessPack physical columns/types/defaults/constraints/indexes: PASS.
- Isolated bad/good shape experiment: bad row `23514`, constraint exact, column none; corrected compatibility row PASS; post-rollback residue 0.
- Focused fixture runner contract after repair: PASS; setup/counts/tenant isolation/cleanup PASS, synthetic remaining 0, external messages 0.
- Fresh empty-database migration: PASS; all 10 migrations applied from zero.
- V10 restored-database forward migration: PASS; no pending migration and all 10 applied checksums exact.
- Repaired fixture 013 against fresh and V10-restored isolated databases: PASS; setup leaves nine synthetic rows, tenant A sees no tenant B records, cleanup leaves zero.
- Existing database/fixture/tenant regressions in a separate throwaway database: PASS; database tenant attack, CNAS/Sales fixture isolation, RC multi-tenant isolation, and pilot multi-user; aggregate residue zero and production database untouched.
- Existing local gates: fixture runtime closure 23/23 PASS; RC13 change wrapper 20/20 PASS; readonly lifecycle 6/6 + sealed 21/21 + initial 14/14 PASS; package provenance 19/19 PASS; shared-host gate PASS; dependency closure 407; secret scan hits 0.
- Prisma generate/validate, TypeScript, scope guard and production build: PASS.
- Commercial readiness and RC11 API tenant-state contracts: PASS.
- Final PR, fixed-merge V11 package and production V11: `PENDING`.

## Current Conclusion

The unique evidence-backed repair is fixture-only. Adding or editing a migration would change a database contract that is already correct and would violate the task's prohibition on speculative or historical migration changes. All pre-PR repository, fresh-database, restored-database, fixture, tenant, build, clean-room, provenance and secret gates have passed, so the branch may proceed to its single repair PR.

## Known Risks, Open Items, and Rollback

- Any fixture, tenant, count, checksum, clean-room, package, secret, or remote-check failure blocks merge and production.
- Before merge, rollback is closing the single repair PR. After merge, revert only the fixture/authority/test record; no database rollback is required because no migration is added.
- Production cutover remains forbidden until the V11 fixed merge package repeats backup/restore, six sealed queries, candidate gates, fixture setup/cleanup and rollback readiness.

## Related Versions

- `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`
  - Relationship: direct source of the embedded runner, deterministic instance, Fixture Authority and cleanup contract.
  - Reason: the repair must retain package-contained identity, secret-free generation, tenant isolation and zero residue while correcting only the invalid BusinessPack data shape.
- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`
  - Relationship: direct source of `FIXTURE_013` command evidence and first-failure preservation.
  - Reason: SQLSTATE, constraint, numeric exit and cleanup result come from its persisted redacted evidence and cannot be replaced by inference.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
  - Relationship: migration-name/checksum reconciliation and pre-cutover compatibility contract.
  - Reason: all 10 names/checksums match, demonstrating why an additional migration is not evidence-backed.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: RC11/3212 baseline, isolated restore and cutover/rollback boundary.
  - Reason: diagnosis uses only a temporary restored database and leaves active production unchanged.
- `RC13_READONLY_QUERY_LIFECYCLE_CONTRACT_REPAIR_V1`
  - Relationship: immediate V10 Authority v2 and six-query lifecycle baseline.
  - Reason: this fixture repair must not modify query assignment, sealed SQL or 407-item closure semantics.
- `COMMERCIAL_READINESS_SPRINT_V1`
  - Relationship: tenant, role, synthetic fixture and manual-send boundaries.
  - Reason: the repaired gate must keep external sending disabled and prove cross-tenant invisibility.

## Historical Records Actually Read and Decision Impact

The recent three original records read were `RC13_READONLY_QUERY_LIFECYCLE_CONTRACT_REPAIR_V1`, `RC13_SEALED_INITIAL_READONLY_QUERY_AND_EXIT_PROPAGATION_REPAIR_V1`, and `RC13_EXECUTION_ROOT_NOEXEC_COMPATIBILITY_REPAIR_V1`. Direct related originals read were `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`, `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`, `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`, `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`, `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`, and `COMMERCIAL_READINESS_SPRINT_V1`.

They required exact persisted failure evidence, immutable embedded fixture assets, unchanged historical migrations, dynamic migration reconciliation, isolated restore diagnostics, zero-residue tenant-safe fixtures, deterministic package identity, and no cutover before real hard gates pass. Those constraints directly caused the fixture-only repair and rejected schema/constraint weakening or a no-op migration.

## Evidence

- Repository-external V11 diagnostic evidence: `marketclaw-rc13-businesspack-migration-surgical-repair-v11/evidence/v10-source/`.
- Original production evidence: `/opt/marketclaw/backups/20260902T084046+0800/closeout-evidence`.
- Final PR, merge, V11 package and production evidence: `PENDING`.

## Index Update

- `docs/version-history/INDEX.md` updated: true
