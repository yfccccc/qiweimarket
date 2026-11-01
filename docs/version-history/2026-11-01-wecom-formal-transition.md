# WECOM_FORMAL_TRANSITION_LOCAL_20261101

Subsequent phase: [real PostgreSQL verification](2026-11-01-wecom-formal-transition-database.md) completed 2026-11-01, found and fixed one cancellation race, and passed 14 database scenarios / 72 related regressions. The original round's evidence and limits below remain historical; real Tencent and owner acceptance are still pending.

- Date / author: 2026-11-01 / Codex.
- Status: LOCAL_IMPLEMENTATION_AND_SYNTHETIC_REGRESSION_PASS; NOT_RELEASED; BLOCKED_OWNER_ACCEPTANCE_MISSING.
- Baseline: `efa020a98949833c5de4f17ba27b56e77490f9c9`, merged PR91 / v1.4.27. This is an uncommitted successor change, not a rebuild or modification of the official artifact.
- UNIQUE_GOAL: repair generic enterprise authorization and test-to-formal transition, using the original Yuanpei tenant's state as the first synthetic regression shape.
- Scope: local source, tests and necessary records. PRODUCTION_DEPLOY_PERMISSION=NONE. No SSH, production database access, Tencent change, payment, real authorization, restart, deployment or image build occurred.

## Root cause and correction

The historical `test_` outcome intentionally remains a guard after expiry. Unbound installation cannot replace credentials while it exists; the only bound renewal previously required an active authorization. A cancelled authorization with historical markers therefore had no formal transition path. Deleting the guard globally or deploying unchanged v1.4.27 would not safely resolve this lifecycle gap.

Reuse existing platform impersonation, signed browser state/cookie, provider session, intent journal and authorization transaction:

1. The platform administrator enters the original tenant and explicitly starts formal authorization. The server derives exactly one existing active/cancelled CorpID from configured SuiteID and authenticated tenant. Query-string enterprise/corp identities are ignored. The overview also filters the configured suite.
2. Configure a fresh pre-authorization session with `auth_type: 0`; require numeric `errcode: 0` before storing `formal_pending` and redirecting. Signed `formal_install` binds SuiteID/CorpID, expires in ten minutes and requires its HttpOnly cookie.
3. A corporate administrator must complete fresh Tencent authorization. The official exchanged CorpID must match the existing tenant's bound identity. An attempt older than the formal intent is rejected before another exchange. Changed/ambiguous mappings, expired/used states, newer test intents and superseded results are rejected under the existing corporate lock.
4. Only successful provisioning changes matching historical outcomes to `test_retired_<original outcome>` in the same transaction. Preserve every row, original outcome suffix, creation/expiry and actor/session references. Preserve an existing consumedAt; previously unconsumed rows receive the formal completion time. The new `formal_completed` intent records current actor/session, attempt hash and completion time.
5. Preserve the original tenant, employees, customers, knowledge and roles; never match by company name. Ordinary tenant-install and unbound notifications cannot invoke this exception. Claim/expiry compare-and-swap prevents restoration of a concurrently retired marker. Old staged/completed attempts cannot overwrite a newer authorization.

Keep `test_` at the front deliberately: the previous release's conservative guard still matches after application rollback, and its consumed-state check rejects retired browser sessions. The newer version excludes only retired markers. Repeat formal renewals preserve their original audit suffixes.

This does not establish order ownership, payment or entitlement dates, change tenant billing/type, or grant paid rights. Current Tencent formal eligibility needs real acceptance. Official documentation retrieval was unavailable this round; protocol choices reuse the existing adapter and previously recorded session contract, not a newly verified live Tencent response.

## CHANGE_SCOPE / DATABASE_CHANGE

- `app/api/admin/wecom/connect/route.ts`, `app/admin/wecom-toolbar/page.tsx`, `components/admin/wecom-toolbar-configuration.tsx`: explicit action, authoritative target selection and confirmation.
- `lib/wecom/browser-state.ts`, `app/api/wecom/install/callback/route.ts`: bound formal state and exact cookie-path clearing.
- `lib/wecom/provider-client.ts`, `lib/wecom/tenant-binding-intent.ts`, `lib/wecom/authorization-service.ts`: formal session, atomic retirement, stale-result/concurrency protection.
- `scripts/wecom-test-reauthorization.test.js`, `scripts/wecom-toolbar-configuration.test.js`: regression.
- DATABASE_CHANGE: no schema/migration. Future authorized execution updates existing authorization/attempt/intent rows only; no tenant/customer/member mutation or deletion. No production write this round.
- No dependency, deployment, capacity gate, callback ACK route, model, reply/copy, payment or Tencent configuration change. No incidental refactoring.

## Validation and limits

Evidence: [local test output](../acceptance/2026-11-01-wecom-formal-transition-tests.log).

- 71/71 targeted tests PASS: formal/test renewal, existing tenant binding, PR91 notification recovery/runtime, entry routing and actual server-rendered action visibility.
- TypeScript 5.9.3 no-emit check: zero diagnostics, using declarations generated from the current Prisma schema.
- Callback protocol acceptance PASS; third-party lifecycle synthetic acceptance PASS. Database cross-process/crash/migration cases explicitly NOT_RUN_NO_DATABASE_URL.
- Yuanpei-shaped synthetic fixture: cancelled original tenant, two expired test_pending, four old exchanged attempts, four users, five customers, two employee bindings and a same-name empty tenant. Completion preserves business data and rejects all four old results without re-exchange.
- Tests cover provider/session rejection, wrong signature/cookie/suite/corp, old pending codes, changed mapping, expiry during exchange, transaction failure, race protection, unrelated tenants and subsequent fresh authorization. Same-code notification/browser cases are fault injection, not asserted normal Tencent delivery.
- Reuse installed dependencies through NODE_PATH: Next runtime/types 16.4.2 versus baseline declaration 16.4.3. This is local regression/type evidence, not locked-dependency build or CI evidence. No dependency installation or application/Docker/WSL/database startup.
- Temporary engine-free Prisma generation was solely for type checks, without database connection. Dependency junction and generated temporary directory were removed afterward; shared dependencies retained.

## Failure recovery and real acceptance

Failed local transactions retain the old authorization and protection. Retry through a fresh formal session/code, never historical-code replay or a manual active-state update. Local rollback cannot reverse Tencent authorization already completed: reconcile external state with the corporate administrator first. Old-version guard/consumption compatibility was checked locally; a real rollback rehearsal remains pending.

Next use an isolated test environment before production approval: verify PostgreSQL transaction rollback and concurrent callbacks; operate the actual administrator browser flow; reject wrong corporate identity; complete fresh authorization, cancellation and renewal; check original bindings/data and employee entry. No further production access is needed to define or develop this correction.

Keep four acceptance results separate: (A) real Tencent notification returns HTTP 200 and exact `success` within 1,000 ms from receipt through completed response, with request-correlated verification/decryption/receiver/persistence/response timing; (B) background task completes and recovers after interruption; (C) canonical formal authorization persists for the exact original tenant; (D) administrator installation and phone use succeed. Synthetic timing and the previous 31 ms database measurement do not establish A. Order/CorpID linkage and entitlement dates remain separate business evidence.

No push, merge, release, production conversion or deployment is authorized by this record. The fixed v1.4.27 artifact remains unchanged; this successor needs its own acceptance and release approval.

## Previous +97-line file

`docs/acceptance/2026-11-01-yuanpei-order-conversion-plan.md` was a newly generated 97-line manual conversion/production-query plan, not runtime code. It was withdrawn because this generic local repair supersedes that nonessential server-query approach. Independent redacted order observations/screenshots, diagnosis and callback evidence remain intact.

## Related Versions / original records read

- `2026-10-31-pr91-formal-delivery.md`: recent artifact/no-rebuild boundary. Preparation status is historical; merged HEAD and existing delivery evidence supersede it.
- `2026-10-28-wecom-callback-ack-recovery.md`: recent async ACK and durable recovery; retain it separately from business success, unchanged here.
- `2026-10-25-mobile-reply-copy-feedback.md`: recent accepted copy behavior, excluded from this scope.
- `2026-10-14-test-authorization-contract-fix.md`: preserve deliberate browser-only protection, one-time exchange and website/notification contract distinctions until explicit formal completion.
- `2026-10-15-test-authorization-origin-fix.md`: preserve configured HTTPS origin and host-only cookie across reverse proxies.

GOAL_PROGRESS: local generic correction verified within synthetic/static boundaries; actual onboarding incomplete.
PROGRESS_DELTA: replaced manual production-query approach with reusable formal transition and targeted regression.
DEVIATION_VALUE: 0. DEVIATION_STATUS: WITHIN_SCOPE.
已完成: source correction, regression/type checks, obsolete-plan withdrawal and scope audit.
BLOCKER: BLOCKED_OWNER_ACCEPTANCE_MISSING; isolated database and real Tencent/phone acceptance unverified.
NEXT_SINGLE_ACTION: validate transaction and rollback in an isolated test environment without production access.
