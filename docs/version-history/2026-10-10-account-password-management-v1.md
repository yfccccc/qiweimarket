# ACCOUNT_PASSWORD_MANAGEMENT_V1

- Date: 2026-10-10
- Status: `PRODUCTION_V144_TECHNICAL_PASS_BLOCKED_BROWSER_ACCEPTANCE_TOOL`
- Baseline: MarketClaw v1.4.3 / `aa03ed4d750ab190fb6c0d591056df0acd98c5aa`
- Target release: `v1.4.4`
- Objective: minimally complete administrator-assigned temporary passwords and safe login-email correction while preserving the existing first-login and self-service password flows.
- Production approval: owner explicitly authorized this MarketClaw-only patch to follow local → GitHub → server and deploy after verification.

## Scope and user-visible result

- Enterprise administrators and platform administrators can keep the existing system-generated 24-hour temporary credential or choose “administrator manual setting” and confirm it.
- The server validates both manual entries against the existing 12–512 character rule. A manually supplied password is hashed, is not echoed by the API, is not written to audit metadata, and is cleared from the browser form after success.
- Password reset keeps the existing target-account behavior: the old password and old sessions become invalid through `authVersion`, `mustChangePassword=true`, and the 24-hour expiry. First login remains blocked from business pages (`307`) and APIs (`428`) until the user changes the password. Self-service change clears the flag and requires a fresh login.
- Existing member email editing remains available for a single-enterprise, non-platform identity. A multi-enterprise identity or an identity that also has platform authority is rejected at the enterprise boundary and must be corrected through the platform account-management entry.
- The platform global profile correction remains atomic, preserves the UnifiedUser ID, memberships, roles and business history, enforces normalized unique email, and invalidates old sessions.

## CHANGE_SCOPE

- Runtime/UI: `app/admin/members/page.tsx`, `app/platform/accounts/page.tsx`, `components/admin/temporary-credential-fields.tsx`.
- APIs: `app/api/admin/route.ts`, `app/api/platform/accounts/route.ts`.
- Account services: `lib/admin/member-management.ts`, `lib/platform/platform-account-management.ts`, `lib/auth/production-credentials.ts`.
- Verification: `scripts/account-password-management-acceptance.js`, `package.json`.
- Documentation: this record, the version index, and the existing v1.4.3 delivery closeout record.
- Permissions: no new role, permission, impersonation or tenant authority.
- APIs: existing endpoints and actions only; optional password/confirmation fields were added to the existing member-create and password-reset requests.
- Security: password plaintext is accepted only in the authorized request, immediately hashed, never audited, and never returned when manually supplied.
- Incidental refactoring or unrelated product development: none.

## DATABASE_CHANGE

- Schema/migration: `NONE`.
- Data additions/modifications/deletions by the patch itself: `NONE`.
- Runtime password/email operations remain scoped to the explicitly selected account and existing audit transaction.

## Verification

- `npx tsc --noEmit`: PASS.
- `npm run test:account-password-management`: PASS with an isolated in-memory transactional account set; administrator manual reset, first change, page/API bypass denial, self-service change, old-password/session invalidation, new-email login, old-email denial, duplicate rollback, multi-enterprise enterprise-boundary denial, unrelated-account stability, authorization denial and plaintext-leak checks all passed.
- `npm run test:unified-account-v132`: PASS.
- `node scripts/admin-console-acceptance.js`: PASS for session-derived identity, forged-tenant rejection, cross-tenant read isolation and pre-query sales denial.
- `npx next build --webpack`: PASS. The default Turbopack command still rejects the pre-existing cross-directory `node_modules` junction; the same verified Webpack path used by v1.4.3 was reused without copying dependencies.
- Production preflight read-only observation: v1.4.3 health is `ok`; current database count of one UnifiedUser spanning more than one enterprise is `0`, and count of UnifiedUser identities simultaneously linked to enterprise membership and platform administration is `0`.
- `npm run lint`: the implementation did not reach a code-scope failure; the repository-wide guard continues to flag pre-existing indexed historical documents containing `nginx`. No guard or historical record was weakened to manufacture a pass.
- The release and production evidence is recorded below. Real authenticated browser acceptance remains blocked by the browser-control helper, not by an observed application error.

## Production deployment (2026-10-10)

- `DEPLOY_STATUS=DEPLOYED`; `VERSION=v1.4.4`; `COMMIT=ac654022dd589bca72babee1b7aa302c9307d308`.
- GitHub release branch `codex/account-password-management-v144` and annotated tag `v1.4.4` both peel to the exact commit. GitHub Actions run `37966128814` completed successfully.
- Registry manifest: `ghcr.io/yinuocheng123-cloud/marketclaw@sha256:868a48e5ea2f393309a516e7331998416646553caaa3b81a99674ac7b98a13ae`. Offline archive: `/opt/marketclaw/release-artifacts/v144-ac65402/artifact/marketclaw-v1.4.4-ac654022dd589bca72babee1b7aa302c9307d308.tar`, `793,355,264` bytes, SHA-256 `be7feb7bc1b768aed34878408dd3420af6620ec4fe42e4e4e303059340052214`.
- Server-loaded image ID: `sha256:62ddefac4a3239bd6581a4dc0b4db82175fa564723d267d4dedd0871f9ac38b1`; OCI version/revision labels match v1.4.4 and the full commit.
- Backup: `/opt/marketclaw/backups/v144-account-password-predeploy/20261009T174343Z/database.dump`, `223,086` bytes, SHA-256 `c3c0e051af8c6fcef22cc0b88fc69e871c43345101401ed666f065515a60933f`.
- `MIGRATION_STATUS=NOT_REQUIRED`; this patch has no schema or data migration.
- Candidate app/Caddy were healthy on project-only port `3253`; login returned 200 and unauthenticated admin/platform account APIs returned 401. The MarketClaw-only upstream include was atomically changed from 3252 to 3253 after `nginx -t`; public health returned `ok` immediately. The previous include is retained at `deployment/marketclaw-active-upstream.pre-v144.inc`.
- `HEALTH_STATUS=PASS`; v1.4.4 app/Caddy and immediate rollback v1.4.3 app/Caddy are healthy. Yuanpei imported knowledge count is `29`, duplicate active content-hash groups are `0`, and observed database connections are `5`. The unrelated `digital-store-trial` app/database remained healthy.
- `ROLLBACK_READY=YES_V143`; v1.4.3 remains running on 3252. The previously retained v1.4.0 recovery assets were not changed or deleted.
- `SCOPE_AUDIT=PASS_MARKETCLAW_ONLY`; no other site, container, database, shared storage, global Nginx file, credential, role or tenant mapping was changed. Only the dedicated `marketclaw-active-upstream.inc` was switched.
- `REGRESSION_STATUS=PASS_LOCAL_CONTRACT_TYPE_BUILD_ADMIN_BOUNDARY_AND_PRODUCTION_TECHNICAL`; the isolated in-memory transactional account suite passed, but it does not replace a real authenticated browser test.
- `BLOCKER=AUTHENTICATED_BROWSER_ACCEPTANCE_TOOL_UNAVAILABLE`: the attached in-app browser and a new same-profile tab each timed out during binding after the required recovery attempts. No Cookie, token or password was extracted; UI automation was stopped. Therefore the five live isolated-account browser operations and the four Yuanpei production business actions are not claimed as passed.

## Rollback and stopping condition

- Application rollback target remains v1.4.3 until v1.4.4 production acceptance completes; v1.4.0 remains the previously retained recovery asset and is not modified.
- No automatic database restore is required because this patch has no migration.
- v1.4.4 deployment and technical verification are complete. Final stopping condition remains the authenticated browser acceptance for the isolated account plus the four Yuanpei business actions; owner/session handoff is required because the browser-control helper could not bind the existing session.

## Related Versions

- [WECOM_EXISTING_TENANT_BINDING_V1](2026-10-09-wecom-existing-tenant-binding-v1.md): establishes the v1.4.3 production baseline, retained artifacts, Yuanpei tenant facts and pending normal-enterprise browser closeout.
- [UNIFIED_ACCOUNT_V132](2026-09-29-unified-account-v132.md): defines UnifiedUser, `authVersion`, forced first-password change, temporary credential expiry and platform/enterprise account boundaries reused here.
- [PLATFORM_ENTERPRISE_IMPERSONATION_V1](2026-09-26-platform-enterprise-impersonation-v1.md): keeps platform delegation bounded and prevents permanent enterprise-role expansion.
- [YUANPEI_ENTERPRISE_ADMIN_SALES_LOOP_V1](2026-10-07-yuanpei-enterprise-admin-sales-loop-v1.md): provides the existing member-management and enterprise business-loop acceptance context.
