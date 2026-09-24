# IDENTITY_ENTRY_ROUTING_V1

- Date: 2026-09-24
- Status: LOCAL_SOURCE_AND_DATABASE_REGRESSION_PASS_BROWSER_INCOMPLETE_NOT_DEPLOYED
- Objective: correct ordinary website identity routing, without changing the accepted four-function UI or authentication/tenant model.
- Actual production: v1.1.4-rc3 / 4ba254ecbe096a169babfa2a049938f616c0b14d, last freshly verified in the preceding release-readiness turn at 2026-09-24T05:03:10Z. Public root redirects to /wecom-sidebar/customer-sandbox and then, for anonymous users, /login?redirect=%2Fwecom-sidebar%2Fcustomer-sandbox.
- Accepted application: fbe7e719d35d71ce889c66af5a6883185f53b3c1. Working parent: PR59 HEAD 838820014f22c3e5802024c3d3af9648d68d0c6e; application source matches accepted candidate. New patch is isolated on codex/four-functions-identity-entry, not merged into PR58/59 or production.

## Evidence and root cause boundary

Owner confirms /platform works and the screenshot says platform administrator. No owner cookie, password, browser storage or exact failing request was obtained. This is not proof that the precise failed request used that same session.

Unmodified production and accepted-candidate login functions were extracted using git show and executed locally. Both return /wecom-sidebar/customer-sandbox when given that redirect query, even when the actual authentication API role is platform_admin. The authentication API correctly signs subject=platform. Proxy checks signature/expiry but does not require enterprise subject; the enterprise page then calls requireApplicationIdentity, which rejects platform subject with AuthenticationRequiredError, uncaught by the old page. The platform page's 返回登录身份首页 link is href=/, which enters the same public redirect. This is a proven code-path defect and matches the reported symptom, not a captured owner-request trace.

Both identity types use the same marketclaw_v1_session cookie, host-only, Path=/; a new successful login replaces the prior cookie under the normal tuple. There is no independent platform-vs-enterprise cookie preference mechanism to silently switch users. A stale enterprise cookie by itself is rejected by enabled/role/authVersion checks and can reach the old unhandled page error; its presence in the owner's failing request remains UNKNOWN. Different Domain/Path duplicate-cookie anomalies were not observed and are not claimed to be ruled out.

## Minimal change

1. Login navigation uses returned bounded server role. Platform always /platform; enterprise users cannot use /platform as a return target; sales cannot use /admin. Legal enterprise workspace/deep links remain. External, login and API destinations are rejected for navigation. This is not permission enforcement; server guards remain authoritative.
2. Shared workspace-page boundary validates the existing enterprise identity. Only AuthenticationRequiredError is handled: validate the platform account and redirect /platform if it is the current valid subject, otherwise redirect the existing login flow. No account switching, cookie clearing, re-enabling, authVersion change or data write.
3. Root and existing shared four-function page use this boundary. Platform layout validates its own identity and sends invalid identities to /login?redirect=%2Fplatform. Database/business exceptions are not converted to login.
4. Existing customer-context source contract follows the new page helper while retaining the real enterprise check and customer/business-pack tenant predicates. No negative test was deleted.

The platform return link and four-function visual components are unchanged. API authentication, signing, subject checks, enabled state, role checks, authVersion and login limiter remain byte-for-byte unchanged from the accepted candidate.

## PR60 relationship

Inspected sealed 7f92d198395f22c47cb679b7b2cdddf953026741's app/lib patch and original V114_ROOT_STALE_SESSION_HOTFIX record. PR60 catches only AuthenticationRequiredError in the older root/customer-sandbox pages. It does not fix role-blind login return routing. Reuse that narrow error-handling principle at the four-function shared page, with explicit valid-platform routing, instead of cherry-picking old pages or importing PR60's branch, images, tests/platform work or release gates. PR60 remains sealed/not deployed.

## Verification

- `node --test scripts/identity-entry.test.js`: 5/5 grouped tests PASS_LOCAL. Executes both old login functions; tests bounded role targets, safe redirects, real auth-mode functions with read-only synthetic dependencies, valid admin/sales/platform, missing/disabled/unsupported/revoked identities, authVersion, platform denial of enterprise identity, propagation of DB errors, unchanged cookie/signing/API contracts and no writes in the page helper.
- `DATABASE_URL=<explicit loopback sales_p0> node scripts/customer-context-acceptance.js`: PASS_LOCAL with actual existing PostgreSQL, including zero/single/multiple customers, invalid/mismatched pack/customer, enterprise arsenal and WeCom mapping scope; fixture-only cleanup.
- `npm run test:wecom-sales-p0`: 28/28 PASS_LOCAL, preserving tenant, provider, SDK, no-auto-send and delayed A-B-A contracts; not real WeCom acceptance.
- Necessary build and auth-boundary checks are recorded separately in the turn's acceptance evidence. Do not infer completion from this document.
- Two browser attempts both reached anonymous login but failed in the diagnostic while trying to read the login response body after navigation; no complete baseline/browser pass. A third attempt using pre-navigation in-page observation was refused by automatic safety review under the two-failure stop rule and was NOT executed. The browser path is stopped pending approval, not replaced by a fabricated success. The capture script remains local uncommitted evidence. No application change was made to bypass that tool restriction.

Test DB was freshly identified as sales_p0 at 127.0.0.1:55441, reused from the existing stopped local cluster. Synthetic temporary platform/enterprise fixtures were retained after failed browser attempts; no production database or credentials used. No owner session was cleared. Generated next-env/tsconfig changes are not part of the patch; pre-existing dirty files are retained.

## Required four-function release dependencies

Explicitly include these already implemented dependencies in the eventual release checklist, not as new unrelated features:

- 20260923110000_sales_followup_drafts: additive draft table and constraints for confirmation/ignore/deduplication and durable followup.
- 20260923140000_wecom_customer_origin: nullable source/creation/creator fields and same-tenant creator foreign key for explicit verified-customer creation.

Production currently has 15 completed migrations; these two make 17. Existing isolated 17-migration and DDL-rollback/old-data tests remain evidence, but not a fresh production recovery guarantee. Apply only after release gates/approval and a current backup with separate restore verification. Application rollback retains the additive structures and new data, passwords and authVersion; no automatic database restore or destructive down migration. No migration executed on production in this turn, and the identity patch itself introduces no schema change.

## Related versions and context used

- WECOM_SALES_P0 (2026-09-23): accepted shared workspace, known real-entry gap, existing isolated regressions and additive migrations; preserve UI and context controls.
- V113_PRODUCTION_RELEASE (2026-09-21 with later updates): actual rc3 source, shared public root redirect, current platform accounts and recovery-safe authVersion; no downgrade or server-source edits.
- WECOM_INSTALL_RECOVERY_V1 (2026-09-20): verified-identity and tenant isolation requirements; no provider/configuration change in this patch.
- V114_ROOT_STALE_SESSION_HOTFIX (2026-09-24, sealed separate worktree): compare original narrow redirect fix rather than duplicate the full hotfix/release task.
- WECOM_THIRD_PARTY_FIRST_AUTH_V1 (2026-09-14): server-derived enterprise/member identity remains unchanged.

## Outcome and stopping condition

Local minimal code prepared; browser chain incomplete; GitHub push/review, required release checks, final production artifact and independent real WeCom acceptance remain pending. No new UI acceptance request. The current operational workaround is the owner-confirmed https://market.zhengmu.cn/platform for a platform account; platform access does not grant enterprise data access. This is not the final production repair.

PRODUCTION_CHANGED=false
