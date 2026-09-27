# MarketClaw Platform Enterprise Lifecycle V1.1

## Metadata

- Version ID: `PLATFORM_ENTERPRISE_LIFECYCLE_V11`
- Application candidate version: `v1.2.4`
- Date: `2026-09-27`
- Status: `LOCAL_BUILD_DATABASE_BROWSER_PASS_PENDING_GITHUB_AND_RELEASE_APPROVAL`
- Baseline commit/tag: `v1.2.3` / `339c36c9a913d59cc5a422061dad9b9600f8e3cd`
- Result application commit: `f9d7763c8cfbe9d8a6d3f7359394fb637089fe03`
- Author: `Codex`

## Objective

Add the minimum enterprise lifecycle foundation needed for platform operations: lifecycle profile fields, list/filter visibility, disable/restore/archive transitions, protected deletion-request state, and inactive-enterprise access enforcement. This release is not billing, subscription automation, or physical enterprise deletion.

## Product Scope and P0 Acceptance

- Platform administrators can create an enterprise with activation date, normal status, formal type, platform-created source and a 365-day service duration.
- Platform administrators can edit type, source and service duration; expiry is recalculated from the original activation date.
- Disable immediately blocks new enterprise-member login and existing enterprise sessions while retaining data and configuration.
- Restore re-enables access. Archive removes the enterprise from the default list and blocks daily use while retaining history.
- The protected deletion entry requires a second explicit confirmation and only records a pending deletion timestamp.
- Enterprise administrators and sales users cannot access platform enterprise management.
- Existing BusinessPack instances are read for display only; tenant isolation and the existing role architecture remain unchanged.

## Changes

- Added seven additive `Enterprise` lifecycle columns, value constraints and a status/type index.
- Added a lifecycle contract and transactional state-transition service with row locking.
- Extended existing enterprise provisioning to set deterministic activation/expiry defaults and to return lifecycle, current BusinessPack and derived last-activity summaries.
- Extended the existing login and server-derived identity checks with one enterprise-status predicate. Session format, cookies, password verification, roles and tenant derivation were not changed.
- Closed active platform impersonation sessions when an enterprise is disabled or archived, and rejected new entry into inactive enterprises.
- Reworked the platform enterprise page into focused create/list components with normal, trial, disabled and archived filters, responsive layout and accessible status text.
- Added static, fresh-database and real production-mode browser acceptance.

## CHANGE_SCOPE

- Database model and migration: `prisma/schema.prisma`, `prisma/migrations/20260927230000_enterprise_lifecycle_management/migration.sql`.
- Lifecycle domain and provisioning: `lib/platform/enterprise-lifecycle-contract.ts`, `lib/platform/enterprise-lifecycle.ts`, `lib/platform/enterprise-provisioning.ts`.
- Existing access boundary extension: `lib/auth-mode.ts`, `lib/platform/impersonation.ts`, `app/api/auth/login/route.ts`, `app/api/platform/impersonation/route.ts`.
- Platform API/UI: `app/api/platform/enterprises/route.ts`, `app/platform/page.tsx`, `components/platform/enterprise-*`, `app/admin/admin.css`.
- Acceptance maintenance: lifecycle scripts, identity/platform tests, and test fixtures updated only to include the new active-enterprise default.
- Incidental refactoring or unrelated development: none.
- Login architecture, permission architecture, tenant isolation, BusinessPack core logic and customer-operation modules: unchanged.

## DATABASE_CHANGE

- `ADD ONLY`: `enterprise_type`, `enterprise_status`, `activated_at`, `service_duration_days`, `expire_at`, `source_type`, `deletion_requested_at` on `Enterprise`; value constraints; one composite index.
- Existing enterprises are backfilled once with active/formal/platform-created defaults and `expire_at = activated_at + service_duration_days`.
- `MODIFY`: no existing column, relation, table or business row is removed or renamed.
- `DELETE`: none. The product has no enterprise-delete API; the protected entry updates only `deletion_requested_at`.
- Migration count becomes 22. The fresh local database applied the complete chain exactly once.
- Rollback path: the application can return to v1.2.3 while additive columns remain; strict schema reversal requires the verified pre-deployment backup and separate destructive authorization.

## Verification

- TypeScript: PASS.
- Prisma schema validation: PASS.
- Production-mode Webpack build: PASS, 29 static/dynamic page groups generated.
- Static lifecycle contract: PASS; seven additive fields, no physical delete, platform-only mutation and unchanged session architecture asserted.
- Fresh PostgreSQL migration chain: PASS, 22 migrations and no failed migration.
- Database lifecycle acceptance: PASS for defaults, 90-day expiry recalculation, disable/restore/archive, impersonation closure, deletion protection and independent-tenant sentinel.
- Real browser acceptance: PASS for create, edit, enter, administrator/sales denial, disable existing and new access, restore, archive, protected deletion, desktop and 390px layout.
- BusinessPack operation-config regression: PASS, including 6/8/7/12/20 template initialization contract and unchanged tenant boundary.
- Platform impersonation, identity-entry and authentication-boundary regressions: PASS.
- Multi-user roles and multi-tenant isolation regressions: PASS; synthetic fixtures cleaned to zero residual rows.
- Knowledge-assets regression: PASS.
- Scope-guard regression: PASS. The repository-wide scope scan still reports a baseline-only conflict in the unchanged v1.2.3 history record; the current task did not weaken the guard or alter that history.

## Current Conclusion

The v1.2.4 application candidate is locally complete and accepted. No GitHub push, tag, image, server migration or production change is authorized yet. Production remains v1.2.3 until a human explicitly approves this exact candidate commit and scope.

## Known Risks and Open Items

- Production migration state, image identity, rollback target and backup must be re-observed read-only immediately before release.
- The additive migration must run once through the established deployment workflow; it must not be replayed manually.
- Final owner acceptance is required after a production deployment.
- The unchanged v1.2.3 history record triggers the existing repository-wide scope scan because its exact path is absent from that gate's historical-record allowlist. This is a baseline governance defect, not a product-code failure; it remains unresolved to avoid unrelated gate changes in this release.

## Related Versions

- `BUSINESSPACK_PRODUCT_MODEL_V123`
  - Relationship: production and rollback baseline.
  - Reason: preserves the template/enterprise-instance separation and current v1.2.3 production identity.
- `PLATFORM_ENTERPRISE_IMPERSONATION_V1`
  - Relationship: enterprise entry and session revocation boundary.
  - Reason: lifecycle transitions reuse the existing audited impersonation mechanism rather than granting enterprise roles.
- `IDENTITY_ENTRY_ROUTING_V1`
  - Relationship: login and role-entry compatibility.
  - Reason: status enforcement is added after existing identity derivation without changing session or routing architecture.
- `ADMIN_CONSOLE_V112`
  - Relationship: platform/admin UI foundation.
  - Reason: the new page reuses the established shell, navigation and accessibility conventions.
- `ENTERPRISE_OPERATION_CONFIG_V1`
  - Relationship: tenant-scoped configuration retention.
  - Reason: disabled and archived enterprises must preserve their operation configuration and BusinessPack data.

## Historical Records Actually Read

- `BUSINESSPACK_PRODUCT_MODEL_V123`: established the production v1.2.3 baseline, immutable industry-template versus tenant-instance boundary and release facts.
- `ENTERPRISE_OPERATION_CONFIG_V11_WHOLE_WOOD_BUSINESSPACK_V1`: established BusinessPack initialization counts and sales read-only boundaries.
- `ENTERPRISE_OPERATION_CONFIG_V1`: established existing schema, role and tenant-isolation controls.
- `PLATFORM_ENTERPRISE_IMPERSONATION_V1`: established the platform-to-enterprise entry, exit and audit contract.
- `IDENTITY_ENTRY_ROUTING_V1`: established the three-role login routing and server-derived identity boundary.
- `ADMIN_CONSOLE_V112`: established the reusable administration shell and UI conventions.

## Evidence

- `docs/acceptance/v124-platform-enterprise-lifecycle.png`
- `docs/acceptance/v124-platform-enterprise-lifecycle-mobile.png`
- Local command output in this task for build, schema, migration, database, browser, role, tenant and regression acceptance.
