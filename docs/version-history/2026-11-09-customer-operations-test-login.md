# CUSTOMER_OPERATIONS_LOCAL_TEST_LOGIN

2026-11-09 / Codex / LOCAL_TEST_LOGIN_ACCEPTANCE_PASS_OWNER_REVIEW_PENDING.

## Objective and root cause
Restore the Issue103 owner preview with the existing AUTH_MODE=test identities, without passwords or production changes. Previous browser fixture/preview depended on a saved password session, while the existing test chooser sent both roles to /. At investigation, the original Next/PostgreSQL processes were stopped. Reused their existing isolated data directory and preview cache.

## Minimal change and boundaries
- app/login/page.tsx: successful existing test-session POST sends test-admin to /admin and test-sales to /. Test mode shows one-click controls and hides password/reset forms; the formal login, reset and redirect functions are byte-identical to HEAD.
- scripts/customer-reports-preview.js: existing local preview launcher obtains a new test session instead of importing an expired password browser-state file. It requires the existing testAuthAvailable endpoint.
- Existing auth implementation, session endpoint, proxy and production startup guard unchanged. Production AUTH_MODE=test startup actually rejected with exit78. No build, push, merge, deployment, production connection or enterprise authorization operation.
- Runtime: NODE_ENV=development, AUTH_MODE=test, app only 127.0.0.1:3217, existing PostgreSQL only 127.0.0.1:55449/customer_operations_v1; notification worker disabled. No Docker or dependency installation.
- DATABASE_CHANGE: no schema/migration/deletion. In this isolated synthetic database only, two existing fixture User emails were aliased to the system's existing test-admin/test-sales identifiers. IDs, roles, enterprise, identity links, passwords and customer ownership retained. Original emails retained in ignored .local-customer-test/test-alias-original.json for scoped rollback. No new accounts or password reset.

## Actual focused acceptance
Headed Edge clicked the actual login buttons. Administrator reaches /admin, dashboard displays the original synthetic enterprise and 112 visible customers. Followup query for 明诚 gives25records; actual Excel button downloads all25. Sales reaches / with 我的客户待办; enterprise query/export403, another owner's export404, owned customer export200 with25records. Switching back to administrator and refreshing preserves the session. Edge is left at /admin, with records and one-click identity selector in companion tabs.

Global synthetic customer/record rows remain342/107; before/after complete-row hash matches. Zero password-login requests and zero observed page errors. Evidence: docs/acceptance/2026-11-09-customer-operations/test-login-results.json, test-login-data-preservation.json, test-login-boundary.json, test-login-enterprise.xlsx and test-login-{admin,records,sales}.png.

Two harness issues recorded honestly: first cold development navigation returned ERR_ABORTED (Next logged Fast Refresh/full reload), then a wrong WeCom navigation locator was used for the sales root workspace. Corrected to its actual heading and resumed sales/final-session checks, preserving completed dashboard/export results. No business functionality changes or full acceptance rerun.

## Related Versions / originals actually read
- 2026-11-09-customer-operations-export-v1: direct delivery predecessor; reuse original fixture, data, branch and successful business acceptance.
- 2026-11-09-wecom-unified-entry-v1 (original in maintenance checkout): latest separate UI candidate; do not import PR102 or change production/WeCom entry.
- 2026-11-07-admin-phone-handoff: authentication predecessor; preserve phone/desktop and production identity protections, do not mint OAuth challenges.

## Retention and stopping condition
Keep this preview, its original database/cache, and task Edge open for owner acceptance; no further implementation. Owner product acceptance remains BLOCKED_OWNER_ACCEPTANCE_MISSING and this local test does not authorize release. Close only these task resources after owner review; retain unique evidence and shared dependencies. Rollback only the two scoped source changes and, if needed, the two recorded synthetic email aliases; no business-data rollback needed.
