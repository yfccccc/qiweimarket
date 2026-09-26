# PLATFORM_WECOM_TOOLBAR_ACCESS_V1

- Date: 2026-09-26
- Status: LOCAL_TARGETED_TEST_TYPECHECK_BUILD_PASS_DEPLOYMENT_PENDING
- Modules: platform navigation, platform-only WeCom toolbar helper route, shared toolbar presentation component
- Baseline: `10c1aa7c50923d5761712f56c51d9099da60837c`
- Production changed: false

## Objective and fixed scope

Allow an existing enabled platform administrator to view and copy the same four public WeCom toolbar names and URLs from `/platform/wecom-toolbar`. The change must not create or modify accounts, grant enterprise identity, query tenant-private data, change WeCom authorization, modify the four feature routes, touch the database schema, or introduce deployment infrastructure.

## Baseline and security boundary

The enterprise-admin helper at `/admin/wecom-toolbar` already generates the four URLs from `APP_ORIGIN`, falling back to `WECOM_APP_ORIGIN`, and provides all clipboard interactions. Platform routes are protected by `requirePlatformAdminIdentity`, while enterprise-private routes and APIs continue to require an enterprise session through `requireApplicationIdentity` or `requireAdminIdentity`.

The platform page therefore reuses only the origin generator and presentational clipboard component. It does not import Prisma, the enterprise admin context, `/api/admin`, customer, knowledge, member, battle-record, or tenant-selection code.

## Changes

- Added `/platform/wecom-toolbar`, guarded by the existing platform layout and an explicit platform identity check.
- Extracted the existing platform chrome into a focused `PlatformShell` so both platform pages share identity display and two navigation entries.
- Added “企微工具栏配置” to the platform navigation without changing the enterprise-management API or form behavior.
- Reused `WecomToolbarConfiguration` and the existing origin-derived URL builder; no URL, feature route, database, account, authorization, or enterprise-private data logic changed.
- Extended the targeted contract test to reject tenant/API dependencies from the new platform page.

## Verification

- `node --test scripts/wecom-toolbar-configuration.test.js`: 3/3 PASS_LOCAL.
- `npx tsc --noEmit`: PASS_LOCAL.
- `APP_ORIGIN=https://market.zhengmu.cn MARKETCLAW_NEXT_DIST_DIR=.next-platform-toolbar npm run build`: PASS_LOCAL; `/platform/wecom-toolbar` is included as a dynamic route.
- Targeted source contract confirms the route uses `requirePlatformAdminIdentity`, the shared origin builder and the shared copy component, and contains no `/api/admin`, enterprise identity, Prisma, customer, knowledge or member dependency.

## Risk, rollback and stopping condition

The new route reads only the enabled platform administrator identity and public application origin. Enterprise-private API guards are unchanged. Rollback is removal of the new route and platform navigation link plus restoration of the previous inline platform shell; no database, account, WeCom, tenant or migration state requires reversal.

Stop after GitHub archival, deployment through the existing Docker/Compose path, authenticated production verification with the existing platform account, and confirmation that enterprise-private endpoints remain denied to the platform session.

## Related Versions and history actually read

- `WECOM_TOOLBAR_CONFIGURATION_HELPER_V1`
  - Relationship: direct feature predecessor.
  - Impact: reuse the exact four origin-derived URLs and copy component; do not add automatic provisioning or WeCom writes.
- `FOUR_FUNCTION_RELEASE_CLOSEOUT_V1`
  - Relationship: current production and rollback baseline.
  - Impact: preserve the existing Compose/shared-Nginx release path and do not reopen migrations, CI infrastructure or four-function logic.
- `IDENTITY_ENTRY_ROUTING_V1`
  - Relationship: current platform-versus-enterprise identity boundary.
  - Impact: platform access is added only under `/platform`; enterprise pages and APIs retain their existing subject and role guards.
- `ADMIN_CONSOLE_V112`
  - Relationship: existing admin/platform visual structure and tenant boundary.
  - Impact: reuse existing shell tokens and avoid a parallel UI or any tenant-private summary on the toolbar page.
