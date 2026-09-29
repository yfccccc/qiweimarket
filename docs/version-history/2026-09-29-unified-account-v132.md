# UNIFIED_ACCOUNT_V132

- Date: 2026-09-29
- Version: v1.3.2
- Status: LOCAL_STATIC_BUILD_AND_CONTRACT_PASS_PENDING_GITHUB_AND_PRODUCTION
- Baseline: v1.3.1 / `4e38ad6ae62bd36123f757a26afa1011acf5b311`
- Objective: one unified login identity with enterprise/role bindings, complete password lifecycle, session revocation, administrator account operations and metadata-only platform rescue.

## Scope and Product Boundary

The single objective is who can safely enter MarketClaw and how an account moves from creation through first login, password maintenance, reset, disable, restore and session revocation. Today Battle, Smart Reply, customer advice, Arsenal, Customer, Followup, BattleRecord, WeCom authorization and private tenant business data are unchanged.

The implementation adds a normalized-email `UnifiedUser` as the canonical credential/session identity. Existing `User` rows remain enterprise/role memberships and existing `PlatformAdmin` rows remain platform permission bindings. Both are linked compatibly; no business-history ownership is rewritten. Existing password hashes are reused. A one-time compatibility path links legacy fixture/old accounts on first login without exposing a credential.

Temporary credentials are generated server-side, expire after 24 hours, are returned only in the create/reset response, and are stored only as the existing PBKDF2-SHA256 hash. First login is restricted to `/account/password`; successful password change replaces the hash, clears the temporary state, increments the unified and legacy session versions, and clears the current cookie. Reset, disable, role correction, profile correction and explicit rescue revocation increment the session version.

Platform administrators can manage account metadata across the platform without querying Customer, Followup, BattleRecord or other tenant-private business content. Enterprise/role rescue allows only `admin` and `sales`. Cross-enterprise correction is rejected when the member has WeCom bindings, created customers, followup drafts, knowledge reviews or content audit history. Last active platform and enterprise administrators remain protected.

## CHANGE_SCOPE

- Authentication and session: unified identity lookup, forced-change claim, temporary-credential expiry, legacy credential compatibility, authVersion validation for platform impersonation.
- Account self-service: `/account/password` and `/api/account` for identity display and password change.
- Enterprise administration: server-generated temporary credentials, create/reset/disable/restore/role operations with tenant predicates and audit.
- Platform administration: `/platform/accounts` and `/api/platform/accounts` for account metadata, enterprise administrator creation, lifecycle/reset, profile and membership correction, and session invalidation.
- UI: small additions to the existing login, session actions, enterprise member and platform shells; no redesign.
- Verification: v1.3.2 account contract and updated auth source assertions.
- Records: this version record and index.

Impacts: account/session APIs and one additive database migration. Permissions remain server-side; roles are unchanged. User business data, WeCom configuration, AI behavior and other sites are unaffected. No incidental refactor or unrelated feature was added.

## DATABASE_CHANGE

- ADD: `UnifiedUser` with normalized unique email, password hash, enabled state, authVersion, forced-change/expiry state, last login and purpose.
- ADD: `AccountAuditEvent` containing actor/target identity, optional enterprise, action, outcome and non-secret metadata.
- ADD: nullable `identityId` foreign keys on existing `User` and `PlatformAdmin`, with compatible backfill.
- MODIFY/DELETE: none. No table, column or business row is dropped or deleted.
- Migration: `20260929100000_unified_account_identity`; must execute once after a verified v1.3.1 backup. Application rollback keeps additive identity/audit data; database restore is reserved for confirmed data corruption and separate destructive authorization.

## Verification Before GitHub

- Prisma format/generate/validate: PASS (validation used a non-secret placeholder URL; no connection).
- TypeScript: PASS.
- Production Webpack build: PASS; 33 page groups, including account and platform-account routes.
- Unified account contract: PASS, including one-time expiring hashed temporary credentials, forced change, reset, disable/restore, last-admin protection, tenant-scoped enterprise operations, metadata-only platform rescue and no password/read endpoint.
- Authentication boundary unit/source checks: signed session/password/limiter checks PASS. The full database-backed auth-mode harness could not run because this workspace has no local `DATABASE_URL`; local Docker was explicitly forbidden. This is not claimed as a database/browser pass and must be closed against the production candidate before cutover.
- v1.3.1 static regressions: Today Battle PASS; Smart Reply PASS; customer advice and adopt/action cycle PASS; weapon scenario and recommendation PASS; paid AI calls in these checks: 0.
- Scope guard and production build: PASS.
- High-confidence secret scan: PASS; `.env` is not tracked. Temporary credentials, passwords, cookies and tokens are not logged or committed.

## Historical Context and Decisions

- `SMART_REPLY_V131`, `TODAY_BATTLE_V130`, `CUSTOMER_ADVICE_ACTION_CYCLE_V129`: preserve all current business pages, manual/AI boundaries and tenant checks.
- `IDENTITY_ENTRY_ROUTING_V1`: preserve one `/login`, bounded three-role destinations and server-derived identity.
- `PLATFORM_ENTERPRISE_LIFECYCLE_V11`: preserve enterprise status gates, platform/enterprise separation and rollback topology.
- `ADMIN_CONSOLE_V112`: reuse the current admin shell and existing member-management surface.
- `COMMERCIAL_READINESS_SPRINT_V1`: preserve password hashing, authVersion and production authentication fail-closed behavior.

## Release and Rollback Gate

GitHub push/PR, exact commit identity, production backup, migration-once evidence, candidate health, real account lifecycle acceptance, baseline production regression and cleanup remain required. v1.3.1 must stay online until the v1.3.2 candidate and migration checks pass. Roll back traffic to v1.3.1 on real authentication, password/session invalidation, permission, tenant isolation, core business or sustained public-health failure; do not classify a runner transport or fixture failure as a product failure.

## Index Update

- `docs/version-history/INDEX.md` updated: `true`.
