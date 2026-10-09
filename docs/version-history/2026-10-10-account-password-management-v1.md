# ACCOUNT_PASSWORD_MANAGEMENT_V1

- Date: 2026-10-10
- Status: `LOCAL_VERIFIED_RELEASE_AUTHORIZED_PENDING_V144_DEPLOYMENT`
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
- Real production browser acceptance and deployment evidence will be appended after the authorized release.

## Rollback and stopping condition

- Application rollback target remains v1.4.3 until v1.4.4 production acceptance completes; v1.4.0 remains the previously retained recovery asset and is not modified.
- No automatic database restore is required because this patch has no migration.
- Stop once v1.4.4 is deployed, the five account flows pass with an isolated test account, normal Yuanpei business acceptance is completed with an authorized enterprise session, and the delivery record is updated.

## Related Versions

- [WECOM_EXISTING_TENANT_BINDING_V1](2026-10-09-wecom-existing-tenant-binding-v1.md): establishes the v1.4.3 production baseline, retained artifacts, Yuanpei tenant facts and pending normal-enterprise browser closeout.
- [UNIFIED_ACCOUNT_V132](2026-09-29-unified-account-v132.md): defines UnifiedUser, `authVersion`, forced first-password change, temporary credential expiry and platform/enterprise account boundaries reused here.
- [PLATFORM_ENTERPRISE_IMPERSONATION_V1](2026-09-26-platform-enterprise-impersonation-v1.md): keeps platform delegation bounded and prevents permanent enterprise-role expansion.
- [YUANPEI_ENTERPRISE_ADMIN_SALES_LOOP_V1](2026-10-07-yuanpei-enterprise-admin-sales-loop-v1.md): provides the existing member-management and enterprise business-loop acceptance context.
