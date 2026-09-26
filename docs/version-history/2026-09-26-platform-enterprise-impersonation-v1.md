# PLATFORM_ENTERPRISE_IMPERSONATION_V1

- Date: 2026-09-26
- Status: LOCAL_BUILD_BROWSER_AND_TENANT_ISOLATION_PASS_PENDING_RELEASE
- Modules: platform enterprise list, signed authentication context, enterprise admin authorization, persistent impersonation banner, operation audit, additive database migration
- Baseline: `00b2db433efc937689a21cf5bfd14ed6dc655414`
- Production changed: false

## Objective and fixed scope

Allow an enabled `platform_admin` to enter one selected enterprise from `/platform`, reuse the existing `/admin` backend with that server-validated tenant context, see a persistent platform-management banner, and explicitly exit back to `/platform`. The platform administrator remains the real actor and is never inserted into or promoted within `User`.

This version does not add CRM or AI behavior, duplicate the enterprise admin UI, change WeCom authorization scope, expose sales-only workspaces to the platform identity, introduce a role editor, or alter deployment infrastructure.

## Security model

- Normal platform sessions retain subject `platform` and cannot call tenant-private admin APIs.
- Entering an enterprise creates a revocable `PlatformImpersonationSession`, an `IMPERSONATION_ENTER` audit event, and a separately signed version-3 session containing only the platform email, server-selected enterprise id, session id and start time.
- Every admin request revalidates the enabled platform administrator, active impersonation row and exact tenant/session/start-time tuple in the database.
- `requireApplicationIdentity` continues accepting only enterprise-user sessions, so impersonation does not become a sales identity and cannot call customer or sales APIs.
- Existing `/admin` APIs derive the enterprise id from the validated server identity. Request-body tenant ids are ignored or rejected, and all cross-tenant update lookups include the active enterprise id.
- Explicit exit atomically closes the impersonation row and records `IMPERSONATION_EXIT`, then restores the normal platform session. A captured pre-exit token is denied after exit.
- Member, knowledge, BusinessPack material/configuration and WeCom-binding writes record the platform administrator, enterprise, impersonation session, action, time and affected object where applicable.

## Database change

Migration `20260926150000_platform_enterprise_impersonation` only creates `PlatformImpersonationSession`, `PlatformImpersonationAudit`, their indexes and restrictive foreign keys. It contains no `DROP`, destructive data transformation or existing-row rewrite.

## Local verification

- `npx tsc --noEmit`: PASS.
- `npx prisma validate`: PASS against the isolated local PostgreSQL database.
- `npm run build` with isolated auth/origin/database configuration and `.next-platform-impersonation`: PASS; all platform, admin and impersonation routes included.
- `npm run test:platform-impersonation`: 3/3 PASS.
- `npm run test:platform-impersonation:acceptance`: PASS against a fresh migrated local PostgreSQL database and the production build in Edge/Chromium.
  - platform → enterprise A → existing admin pages: PASS
  - A read/write and B denial: PASS
  - explicit exit → `/platform`: PASS
  - ended-token replay: DENY
  - platform without context → tenant admin API: DENY
  - enterprise admin → platform API: DENY
  - sales → admin/platform API: DENY
  - switch to B with no A residue and B read/write: PASS
  - desktop and 320px persistent banner/exit control: PASS
  - enter/exit/member/knowledge audit source: PASS
- Existing regressions: auth mode PASS, v1 auth boundary PASS, customer context PASS, knowledge MVP PASS, toolbar helper 3/3 PASS, multi-tenant isolation PASS.
- Database tenant-attack suite on a separately migrated test database: PASS; all cross-tenant customer, record, arsenal, phrase and loader mutations rejected with zero residue.
- Production data used: false.

## Scope audit and rollback

The application diff is limited to the platform entry control, distinct signed impersonation context, existing admin-shell banner/exit behavior, tenant-derived admin authorization, key-write audit calls, two additive tables, targeted tests and this version record. No four-feature business logic, customer/sales API, production configuration, WeCom authorization flow or unrelated UI is changed.

Rollback before production is the baseline commit. After migration, application rollback remains compatible because the two new tables are additive and unused by the baseline; they should be retained rather than destructively dropped.

## Related Versions and history actually read

- `PLATFORM_WECOM_TOOLBAR_ACCESS_V1`
  - Relationship: immediate platform UI and production predecessor.
  - Impact: reuse the platform shell and preserve the prior rule that normal platform mode has no tenant-private data access.
- `WECOM_TOOLBAR_CONFIGURATION_HELPER_V1`
  - Relationship: existing enterprise-admin page reused during impersonation.
  - Impact: no toolbar URL, copy logic or WeCom configuration behavior is changed.
- `FOUR_FUNCTION_RELEASE_CLOSEOUT_V1`
  - Relationship: current release discipline and production topology context.
  - Impact: use the established GitHub and Docker/Compose path; do not reopen CI, runner or image-governance work.
- `IDENTITY_ENTRY_ROUTING_V1`
  - Relationship: direct signed-session and role-routing predecessor.
  - Impact: preserve platform/enterprise subject separation and sales/admin routing.
- `ADMIN_CONSOLE_V112`
  - Relationship: enterprise admin shell and server-derived tenant boundary.
  - Impact: reuse `/admin` rather than create a second enterprise backend.
- `V113_PRODUCTION_RELEASE`
  - Relationship: current production, rollback and shared-host release record.
  - Impact: current production facts must be re-observed before deployment; historical ports or image identities are not assumed.
- `WECOM_SALES_P0`
  - Relationship: customer/sales tenant-isolation and session-boundary baseline.
  - Impact: impersonation is deliberately excluded from `requireApplicationIdentity`, preserving sales and customer isolation.
- `WECOM_INSTALL_RECOVERY_V1` and `WECOM_THIRD_PARTY_FIRST_AUTH_V1`
  - Relationship: current WeCom authorization and employee binding model.
  - Impact: platform management may reuse the existing enterprise binding endpoint only within the selected tenant and active existing authorization; Suite and authorization scope are unchanged.
