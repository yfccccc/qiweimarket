# WECOM_FORMAL_TRANSITION_DATABASE_20261101

- Date / author: 2026-11-01 (Asia/Shanghai) / Codex.
- Status: ISOLATED_POSTGRES_VERIFIED; DRAFT_PR_PUBLICATION_AUTHORIZED; NOT_DEPLOYED.
- Baseline: merged PR91 `efa020a98949833c5de4f17ba27b56e77490f9c9` plus the preceding uncommitted generic formal-transition correction.
- UNIQUE_GOAL: prove the transition's PostgreSQL transactions, concurrency, failure recovery and enterprise isolation, fixing only a reproduced boundary defect.
- PRODUCTION_DEPLOY_PERMISSION=NONE. No production connection, SSH, Tencent operation, genuine authorization code, deployment or v1.4.27 image rebuild.

## Environment and evidence

Reused installed PostgreSQL 17.4 binaries to create a separate temporary native cluster and database `marketclaw_formal_test`, listening only on `127.0.0.1:55491`. Current Prisma schema was applied to this disposable database; this is transaction validation, not a production migration rehearsal. Used real Prisma/PostgreSQL connections, row/advisory locks, triggers and server transactions. Only Tencent responses were simulated; network fetches were forbidden. No .env or production credentials were loaded.

The conversion suite created 14 distinct CorpIDs / tenants with deliberately identical enterprise names, 28 employee bindings and synthetic business records. Dedicated test transactions were interrupted using PostgreSQL exceptions and `pg_terminate_backend`; recovery also used separate Node authorization worker processes and an actual process kill.

Evidence: [redacted structured results and source hashes](../acceptance/2026-11-01-wecom-formal-transition-database.json), [before/after and regression output](../acceptance/2026-11-01-wecom-formal-transition-database.log).

## A–D. Results

All 14 conversion scenarios PASS:

| Scenario | Observed result |
| --- | --- |
| Normal test-to-formal transition | Original tenant retained, two historical guards retired atomically, business records unchanged |
| PostgreSQL exception at final intent update | Authorization and historical guards fully rolled back; exchanged result retained; fresh session/code succeeds |
| Backend termination inside transaction | Server rolls back already-executed changes; tenant, original authorization, guards and employee bindings retained |
| Two requests for one formal state/code | One completes, one is rejected; exactly one exchange and one formal completion |
| Two concurrent formal states/codes | One completes, the other is rejected as superseded; one canonical authorization / formal completion; each new code exchanged at most once |
| Old exchanged result after new formal completion | Rejected; newer authorization and credential remain unchanged, no second exchange |
| Cancellation during exchange, originally active | Cancellation wins; no retirement or resurrection |
| Cancellation during exchange, already cancelled | Cancellation wins after the reproduced fix; old protection retained |
| Cancellation after formal completion | Authorization becomes cancelled; duplicate notification does not revoke user sessions twice |
| Stale cancellation after newer formal grant | New authorization retained |
| Process exit/restart and kill after durable exchange | New worker recovers pending notification and stored exchange; exactly one provider exchange across processes |
| Wrong CorpID with the same enterprise name | Rejected; neither tenant is moved/merged and their bindings remain unchanged |
| New formal grant after a repeated cancellation | A demonstrably later fresh authorization succeeds; cancellation protection is not permanent lockout |
| Unrelated enterprise | Authorization, guards, tenant, users, customers and employee bindings unchanged across other scenarios |

Additional verification: existing tenant-binding database suite PASS (including knowledge/customer/permission preservation), notification database suite 8/8 PASS, full related automated regression 72/72 PASS, TypeScript 5.9.3 no-emit check zero diagnostics, callback protocol and third-party synthetic lifecycle suites PASS. The latter's historical database migration-probe branch was not run; the actual PostgreSQL evidence comes from the three explicitly executed database suites above.

## E. Reproduced defect and minimal fix

The initial real-database run passed 11/12 scenarios but failed cancellation during formal exchange when the original authorization was already `cancelled`. `cancelAuthorization` correctly stores a new cancellation receipt but does not refresh cancelledAt for an already-cancelled row. Browser provisioning only consulted the old cancelledAt, so it could incorrectly reactivate after this newer cancellation.

Changed only the relevant browser-provisioning branch in `lib/wecom/authorization-service.ts`: under the existing corporate lock, also read the newest durable cancellation receipt. A cancellation at or after the attempt's start second blocks completion. Same-second ties conservatively favor cancellation, matching the existing provider-notification policy. A new authorization in a later second remains possible. The final 14/14 real-database run and 72/72 regression include this fix.

Other test corrections, not product changes:

- Existing binding fixture lacked the now-required cancellation timestamp; supply it, prove the replacement grant is in a later second, and clean up only its own cancellation receipts.
- Cold local pools produced the existing bounded transaction-wait failure (`P2028`) during six concurrent duplicate receipts. Keep the runtime's 200 ms wait / 650 ms transaction bounds unchanged. The test accepts only the expected stage-failure/P2028 path, retries it, and still requires one durable receipt/attempt, original expiry and one exchange. This proves safe retry behavior; it does not prove every burst request receives success or establish real Tencent response timing.
- Test failure reporting now exposes only allowlisted cause/category codes; no query parameters or credentials.

## Scope, recovery and PR eligibility

CHANGE_SCOPE for this round: one focused runtime correction; new `scripts/wecom-formal-transition-database.js`; one new unit regression in `scripts/wecom-test-reauthorization.test.js`; the two existing database-fixture corrections above; evidence and version index. No other product feature, dependency, callback ACK timing rule or deployment rule changed.

DATABASE_CHANGE: no application schema/migration. Test schema, triggers, fixture records and backend termination existed only in the newly created disposable cluster. Runtime changes use existing authorization-notification data. No production data changes.

Confirmed recovery boundaries: local transaction failure preserves original protection and business data; persisted background exchanges recover without another exchange. A failed/consumed browser formal state still requires a fresh authorized browser session/code—worker recovery must not bypass that guard. Local rollback cannot reverse an actual Tencent-side grant; that remains a separate live acceptance concern.

Eligible for a **Draft PR for code review**, not an official merge/release/deployment. Locked-dependency CI, real browser/Tencent installation, the real sub-one-second callback, phone use and owner acceptance remain pending. Reused installed Next 16.4.2 for local tests/types against a baseline declaring 16.4.3; no locked-dependency build is claimed. No GitHub write occurred during the database-verification phase.

Subsequent owner authorization on 2026-11-01 permits publishing this exact scoped correction to `codex/wecom-test-to-formal` and opening an independent Draft PR against main. The publication scope is eight runtime files, five test files and six version/evidence files (19 total); prior capacity, order and Tencent-console investigation files remain local and excluded. No merge, official tag, release-image workflow, production deployment or Tencent/database change is authorized. CI status is reported on the Draft PR; local test results do not substitute for it.

The temporary database was stopped cleanly. Its data, generated client, synthetic counters, temporary logs and dependency junction were removed (93.85 MiB). Shared dependencies and all prior assets remained intact; evidence was saved first. Docker/WSL were not started.

Reproduction: prepare an empty independent PostgreSQL database named `marketclaw_formal_test` on loopback, apply the current schema, and run `node scripts/wecom-formal-transition-database.js` with an explicit local DATABASE_URL, NODE_ENV=test and an existing task-only MARKETCLAW_DATABASE_TEST_TEMP directory. MARKETCLAW_PRISMA_CLIENT_PATH can select a generated current-schema client. The script rejects production mode, non-loopback targets, other database names and a nonempty suite store; it never loads credentials from .env. Its fixtures must be disposed of with the dedicated test database, not through production cleanup.

## Related Versions / context

- `2026-11-01-wecom-formal-transition.md`: directly preceding implementation and 71-test boundary; this record supplies the missing real PostgreSQL proof and supersedes its database-pending status only.
- `2026-10-31-pr91-formal-delivery.md`: fixed artifact identity / no-rebuild boundary, retained.
- `2026-10-28-wecom-callback-ack-recovery.md`: durable notification recovery and cancellation ordering; reused the actual service/worker and existing database suite.
- `2026-10-14-test-authorization-contract-fix.md` and `2026-10-15-test-authorization-origin-fix.md`: preserved signed browser-only protection and exact tenant/corp selection. Previously read original records remain applicable; no repeated production investigation.

GOAL_PROGRESS: isolated PostgreSQL phase complete.
PROGRESS_DELTA: real database proof replaces mock-only evidence; one cancellation race reproduced and fixed.
DEVIATION_VALUE: 0. DEVIATION_STATUS: WITHIN_SCOPE.
已完成: 14 conversion scenarios, existing database suites, 72 regressions, type/protocol checks, evidence and temporary-resource cleanup.
BLOCKER: none for this database phase; official merge/release remains BLOCKED_OWNER_ACCEPTANCE_MISSING.
NEXT_SINGLE_ACTION: publish the owner-authorized scoped branch as a Draft PR and report its exact commit and CI status.
