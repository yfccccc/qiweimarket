# RC13_PRISMA_CONNECTION_EXHAUSTION_REPAIR_V1

## Metadata

- Version ID: `RC13_PRISMA_CONNECTION_EXHAUSTION_REPAIR_V1`
- Date: `2026-09-02`
- Status: `FIX_REQUIRED`
- Modules: Prisma runtime singleton, PostgreSQL pool budget, customer-sandbox query fanout, shared-host capacity gate, fixture connection lifecycle
- Baseline commit: `4cada858d4a62fdf43eed026f44e569c5957266f`
- Failed candidate: RC13 V11; production safely restored to RC11 on port 3212
- Result PR: `#36`, Draft; merge and candidate package remain blocked by the unproven aggregate maximum connection budget.

## Objective

Prove the exact cause of the post-cutover Prisma `P2037` / PostgreSQL `FATAL: sorry, too many clients already`, implement the smallest repository repair that remains safe while RC11 and a candidate coexist, and produce a fully tested immutable candidate without deploying, cutting over, changing PostgreSQL capacity, or weakening any production gate.

## Evidence-backed Root Cause

The controlled production read-only snapshot reports `max_connections=30`, `superuser_reserved_connections=3`, and 21 existing client backends, all idle. The three client groups were 10, 10 and 1 connections. RC11 was one healthy Next server process with zero restarts; its redacted `DATABASE_URL` had neither `connection_limit` nor `pool_timeout`. There were no idle-in-transaction sessions or long transactions.

The V11 build contained two compiled copies of the Prisma module. Each used `globalThis.prisma ?? new PrismaClient()`, but production skipped assignment to the global slot. One Next server process could therefore create two independent default-sized Prisma pools. These pools are finite and CPU-dependent, not unlimited. An isolated PostgreSQL reproduction with the production limits and 21 held connections produced `P2037` / `too many clients`; two default-pool clients reached 28 connections in the calibrated topology. The exact historical production peak and per-module runtime instance count were not sampled.

The customer-sandbox path was the trigger, not the primary defect. Before repair its initial server render resolved the same BusinessPack twice and issued nine database queries with maximum parallelism six. No evidence supports long transactions, a Prisma schema/migration mismatch, production database corruption, or a need to raise `max_connections`.

## Minimal Repair

- Give every compiled server module the same production `globalThis.__marketclawPrismaClient` slot and always publish the single constructed client into it.
- Seal application and fixture Prisma URLs to `connection_limit=2` and `pool_timeout=10`; reject configuration drift instead of silently accepting a larger pool.
- Reuse the already-resolved BusinessPack when reading battle state, reducing the customer-sandbox initial render from nine queries to eight while preserving the six-query parallel read and all tenant checks.
- Compute ordinary database capacity globally as `max_connections - superuser_reserved_connections - all client backends`, then require room for candidate web 2 + transient migration/fixture 2 + safety reserve 2.
- Preserve RC11 as the rollback instance. With 21 observed existing connections, candidate 2 and transient 2, the measured-topology peak is 25. This is NOT a worst-case bound. Including the required reserve of 2 gives 27, which fails the requested strict inequality against the ordinary limit of 27. The existing capacity gate therefore rejects available capacity of 6 or less; 7 is its minimum passing value.
- Keep the fixture runner's existing unconditional `$disconnect()` and add deterministic proof that both success and injected failure paths call it.
- Bump readonly-query Authority from V2 to V3 because the sealed capacity SQL and controller hashes and semantics changed; the six-query lifecycle assignment is unchanged.
- Re-seal the modified fixture runner in the existing Fixture Authority and regenerate the existing runtime dependency lock. No database schema or migration changes are made.

## Required Validation

- Source and compiled-bundle Prisma singleton/creation-site constraint.
- Pool-policy drift rejection and insufficient-capacity fail-closed injection.
- Fixture success/failure disconnect, migration process exit, fixture 23/23 closure and zero residue.
- Fresh database migration 10/10 and restored/second forward migration no pending.
- ADMIN, SALES, same-tenant and cross-tenant browser/API boundaries.
- Two-instance RC11-equivalent plus candidate load for at least 90 uninterrupted minutes, recording connections, transaction states, errors and restarts every minute.
- Existing typecheck, lint/scope, build, unit, integration, security, adversarial, release-chain, provenance, clean-room and secret checks.

## Validation Result

- Isolated P2037 reproduction before repair: PASS; two default-pool clients reached 28 connections and returned P2037 / too-many-clients.
- Fresh database migrations: 10/10 PASS; repeat and restored forward migration: no pending.
- Fixture/runtime closure: 23/23 PASS; runner setup/counts/cleanup PASS; success and injected-failure disconnect PASS; synthetic remaining 0.
- ADMIN browser and core path PASS; SALES login PASS and admin access denied; same tenant 200; cross tenant 404/context unavailable; foreign data leaked false.
- Measured-topology dual instance soak: PASS for 90 uninterrupted minutes, 91 samples and 2730 requests. Observed peak 25 with a two-connection transient pool, ending baseline 23, HTTP errors 0, P2037 0, too-many-clients 0, idle-in-transaction 0, restarts 0 and monotonic growth false. Fixed synthetic other-service holders do not prove the maximum budgets of the unchanged RC11, RC9 and internal-pilot consumers.
- Typecheck, lint/scope, production build, unit, integration, security, adversarial, shared-host release chain, package provenance/clean-room, dependency audit and modified/evidence secret scans: PASS.
- Production remained RC11 on port 3212; production cutover, database mutation, restart, reverse-proxy change and external message counts are all zero.

## Safety and Rollback

- Final review: do not merge PR #36 or generate a candidate package while existing consumer maxima are unknown. The original 21-connection snapshot and the completed soak are not a configured aggregate bound. RC11's tagged source retains the production-only global-assignment omission, and the snapshot contains no RC9/internal-pilot pool maxima.
- The reserve-inclusive inequality is strict. The equality boundary is now a deterministic failure case; this tightens the existing gate and does not add a lifecycle phase, query or production action. Authority V3 is still an unmerged draft, so its controller hash and dependency lock are regenerated in the same PR.
- Final-head GitHub checks must pass again after this boundary correction. Prior 10/10 checks on `2eb5c3a1ebfc5edc69d4dd9af4441e15c0c7b153` do not certify a later head.

- Production remains RC11 active on port 3212; this version performs no production deployment, cutover, rollback, restart, reverse-proxy change, database mutation, credential submission or external message.
- The code repair has no migration. Before deployment, rollback is reverting the repair commit. A later production window must retain RC11 and must stop before cutover if the global connection budget or any hard gate is not closed.
- Raising PostgreSQL `max_connections`, stopping RC11 to make room, editing a server checkout, or ignoring P2037 is explicitly rejected.

## Related Versions

- `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1`
  - Relationship: immediate merge baseline and V11 production evidence source.
  - Reason: the BusinessPack shape repair and its 10/10 migrations and 23/23 fixtures must remain intact.
- `RC13_READONLY_QUERY_LIFECYCLE_CONTRACT_REPAIR_V1`
  - Relationship: six-query Authority V2 and lifecycle-controller baseline.
  - Reason: capacity SQL semantics change requires a formal Authority version update without changing phase allocation.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - Relationship: shared PostgreSQL, blue/green ports, fixed rollback and capacity precondition.
  - Reason: the repair budget must include the active RC11 rollback instance and every other database consumer.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
  - Relationship: dynamic migration reconciliation and shared-host deployment contract.
  - Reason: connection policy must be repository-bound and must not require direct server edits or a database capacity change.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`
  - Relationship: production Next runtime image and pinned runtime baseline.
  - Reason: singleton behavior is verified in the actual production bundle shape and must retain the pinned image security posture.
- `COMMERCIAL_READINESS_SPRINT_V1`
  - Relationship: ADMIN/SALES, tenant isolation, browser and manual-send boundaries.
  - Reason: reducing query fanout must not alter authorization, tenant visibility or the prohibition on automatic external messaging.

## Historical Records Actually Read and Decision Impact

The latest three originals read were `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1`, `RC13_READONLY_QUERY_LIFECYCLE_CONTRACT_REPAIR_V1`, and `RC13_SEALED_INITIAL_READONLY_QUERY_AND_EXIT_PROPAGATION_REPAIR_V1`. Related originals recursively read included `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`, `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`, `RC13_CONTAINER_SECURITY_REMEDIATION_V1`, `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`, `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`, `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`, and `COMMERCIAL_READINESS_SPRINT_V1`.

Those records required GitHub-only source identity, sealed read-only SQL, global shared-database accounting, an always-available rollback target, deterministic fixtures, zero residue, preserved first failures and no external sends. They directly rule out increasing capacity, stopping RC11, editing production, changing migrations or treating a single successful page load as proof.

## Evidence

- Repository-external diagnostic and validation evidence: `marketclaw-rc13-prisma-connection-exhaustion-evidence-v1/`.
- Original V11 production closeout evidence: `marketclaw-rc13-businesspack-migration-surgical-repair-v11/evidence/production-closeout/`.
- Final PR, merge, image and package: `PENDING`.

## Index Update

- `docs/version-history/INDEX.md` updated: true
