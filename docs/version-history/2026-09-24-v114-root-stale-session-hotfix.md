# V114_ROOT_STALE_SESSION_HOTFIX

## Metadata

- Version ID: `V114_ROOT_STALE_SESSION_HOTFIX`
- Date: 2026-09-24
- Status: LOCAL_FIX_PREPARED_PRODUCTION_UNCHANGED
- Modules: root customer-sandbox entry, required authentication handoff
- Baseline: production `v1.1.4-rc3` commit `4ba254ecbe096a169babfa2a049938f616c0b14d`

## Objective

Prevent a still-validly-signed but database-revoked enterprise session from rendering the generic Next.js server-error page at the ordinary website root. Preserve anonymous redirects, valid sessions, tenant checks, credentials, data, WeCom configuration, and production topology.

## Baseline Before Change

Public traffic was freshly verified as `market.zhengmu.cn -> 127.0.0.1:3227 -> marketclaw-v114rc3-candidate-app-1`, with OCI version `v1.1.4-rc3` and revision `4ba254ec...`. Production logs contained four `AuthenticationRequiredError` entries with digest `2079631665`. The proxy accepted a cryptographically valid, unexpired session before the customer-sandbox page rejected its missing/disabled/revoked identity or mismatched `authVersion`; the page did not handle that expected authentication transition.

Fresh isolated HTTP sessions showed anonymous root access reaching the login page and newly authenticated admin/sales sessions reaching the customer sandbox and their scoped APIs. The incident therefore affects stale/revoked browser sessions rather than all users or the database generally.

## Change

The production-baseline customer-sandbox identity boundary now catches only `AuthenticationRequiredError` from `requireApplicationIdentity()` and redirects to the existing login page with the fixed customer-sandbox return target. Other exceptions still fail closed. No cookie is cleared, no password is changed, and no tenant data is queried after authentication rejection. A focused acceptance test executes the real helper and verifies the redirect.

## Verification

- `npm run test:root-stale-session`: PASS against the real identity boundary. Anonymous sessions do not query the database; disabled and `authVersion`-mismatched sessions redirect; valid admin and sales identities pass through; database failures are not converted to login redirects; the fixed return target and public login path do not create a login loop; no write-capable Prisma method is provided to the test.
- `npx tsc --noEmit`: PASS.
- `npm run lint`: PASS (`scopeGuard=PASS`, indexed files only).
- `npm run test:v1-auth-boundary`: PASS.
- `npm run test:wecom-sidebar`: PASS.
- `npm run build`: PASS with the repository-standard Next.js 16.3.3 Turbopack production build after generating the pinned Prisma 6.12.0 client; compilation, TypeScript, page-data collection, static generation, and route finalization all completed.
- `npm run test:customer-context`: NOT RUN because the isolated worktree intentionally has no `DATABASE_URL`; no database was connected or changed for this hotfix. The focused test and the earlier read-only production checks cover valid admin/sales access without business writes.
- Existing production-baseline `npm run test:auth-mode`: FAIL on its pre-existing source regex expecting a two-argument session call while the production source uses four arguments. This unrelated assertion was not weakened or edited.
- Production deployment and browser rendering: not performed or claimed.

## Current Conclusion

The smallest source fix is prepared locally on a branch based directly on the running production commit. Production, PR58, PR59, WeCom settings, server resources, database, passwords, and traffic are unchanged. GitHub review, fixed-artifact verification, owner approval, and production deployment remain required.

## Risks and Rollback

The change covers the confirmed ordinary root landing page. It intentionally does not redesign global session middleware or change other protected pages. Rollback is restoring the unmodified `v1.1.4-rc3` application image; no database or configuration rollback is required.

## Related Versions

- `V113_PRODUCTION_RELEASE`
  - 关系：相同正式公网拓扑、账号恢复和 `authVersion` 会话撤销链。
  - 原因：确认当前运行身份，并解释旧会话为何在数据库侧失效。
- `WECOM_INSTALL_RECOVERY_V1`
  - 关系：相同认证失败与安全恢复边界。
  - 原因：要求认证失败保持 fail-closed，且不得复制或重置凭据。
- `V112_RELEASE_PREPARATION`
  - 关系：固定制品、发布门禁和回滚边界。
  - 原因：热修复不得绕过本地验证、GitHub、固定制品和批准发布。
- `WECOM_THIRD_PARTY_FIRST_AUTH_V1`
  - 关系：服务端可信身份和租户隔离。
  - 原因：重定向只能处理认证失效，不能放宽企业、角色或客户范围。

## Historical Records Actually Read

- Recent: `V113_PRODUCTION_RELEASE`, `WECOM_INSTALL_RECOVERY_V1`, `V112_RELEASE_PREPARATION`.
- Relevant: `WECOM_THIRD_PARTY_FIRST_AUTH_V1` and the current clean-rebuild charter.
- Impact: the fix stays on the exact running source baseline, preserves `authVersion` revocation and tenant checks, and requires the normal release path before production use.
