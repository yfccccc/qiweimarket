# WECOM_SMART_REPLY_OAUTH_V1

- Date: 2026-09-26
- Status: LOCAL_PASS_PENDING_PRODUCTION_CONFIG
- Modules: WeCom toolbar URL helper, third-party employee OAuth callback, targeted acceptance tests
- Baseline: `a3362750020dd14c709350d272fd3c1032e6bc73`
- Production changed: false

## Objective and fixed scope

Remove only the legacy custom WeCom customer-chat toolbar page named `market`, and route the single `智能回复` toolbar page through the existing MarketClaw third-party employee OAuth flow. A WeCom member must obtain a server-validated enterprise/member identity, a MarketClaw enterprise session, and then reach `/wecom-sidebar/reply` without seeing the email/password login page.

This version does not uninstall the MarketClaw third-party application, change enterprise authorization, expand Suite scopes, add automatic toolbar APIs, modify the other three feature entries, change business logic, or add a database migration.

## Root cause and minimal change

The toolbar helper generated `/wecom-sidebar/reply`, which is intentionally protected by the normal MarketClaw session boundary. An unauthenticated WeCom member therefore reached `/login` before the existing third-party OAuth route could run. The existing public `/wecom` page already redirects to `/api/wecom/oauth/start`, and the callback already resolves the official `corpId`/`userId`, active authorization and exact employee binding before issuing a session.

The minimal application change is:

- generate the `智能回复` toolbar URL as `/wecom`;
- keep the existing official `snsapi_base` third-party OAuth and server-derived tenant/member checks;
- after successful session issuance, redirect to `/wecom-sidebar/reply` instead of the historical customer-sandbox page.

## Local verification

- `node --test scripts/wecom-toolbar-configuration.test.js`: 4/4 PASS, including OAuth entry and no login redirect contract.
- `npm run test:wecom-third-party`: PASS; employee identity, active authorization, tenant binding, session issuance, cancellation race and cross-tenant denial covered.
- `npx tsc --noEmit`: PASS.
- `npm run build`: PASS; `/wecom`, OAuth start/callback and smart-reply route included.
- `npm run test:v1-auth-boundary`: PASS.
- `npm run test:auth-mode` against the existing isolated `127.0.0.1:55441/sales_p0`: PASS; enterprise-admin authorization and production bypass guards unchanged.
- `npm run test:rc-multi-tenant-isolation` against the isolated database: PASS with zero cross-tenant leakage and zero residual fixture rows.
- `node scripts/wecom-onboarding-database.js` against the isolated database: PASS; official-identity simulation, member onboarding, corp isolation, cancellation/version handling and callback session path covered.
- `npm run test:platform-impersonation`: 3/3 PASS; platform identity remains distinct.
- Production database used: false. The existing isolated PostgreSQL was stopped immediately after verification.

## Production configuration and acceptance

Pending. The only authorized WeCom configuration changes are deletion of the legacy custom toolbar page named `market` and setting the existing `智能回复` page URL to the production `/wecom` entry. The third-party application and enterprise authorization must remain present and unchanged. Deleting the cloud configuration requires an immediate confirmation at the final deletion action.

## Rollback

Application rollback is the previous production commit. There is no schema change. WeCom configuration rollback is to restore only the prior `智能回复` URL if needed; the legacy `market` custom page is not part of the application or authorization rollback.

## Related Versions and history actually read

- `PLATFORM_ENTERPRISE_IMPERSONATION_V1`
  - Relationship: current production release and authentication boundary baseline.
  - Impact: preserve enterprise/platform identity separation and current production topology.
- `PLATFORM_WECOM_TOOLBAR_ACCESS_V1`
  - Relationship: platform-side toolbar helper access.
  - Impact: reuse the same origin-derived configuration data; do not grant tenant-private access.
- `WECOM_TOOLBAR_CONFIGURATION_HELPER_V1`
  - Relationship: source of the existing toolbar URL helper.
  - Impact: change only the smart-reply URL; keep the remaining three entries and manual-copy behavior unchanged.
- `FOUR_FUNCTION_RELEASE_CLOSEOUT_V1`
  - Relationship: lightweight local-equivalent release discipline.
  - Impact: do not reopen GitHub Actions, runner or release-infrastructure work.
- `WECOM_THIRD_PARTY_FIRST_AUTH_V1`
  - Relationship: existing third-party employee OAuth implementation.
  - Impact: reuse official `getuserinfo3rd`, active authorization and employee binding; do not invent an alternate login credential.
- `WECOM_INSTALL_RECOVERY_V1`
  - Relationship: Suite authorization persistence and cancellation behavior.
  - Impact: preserve authorization records and do not uninstall or reauthorize the application.
- `WECOM_SALES_P0`
  - Relationship: member/customer tenant-isolation baseline.
  - Impact: keep tenant identity server-derived and deny cross-enterprise bindings.
