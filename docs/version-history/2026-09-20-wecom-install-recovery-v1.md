# WECOM_INSTALL_RECOVERY_V1

## Metadata

- Version ID: `WECOM_INSTALL_RECOVERY_V1`
- Date: `2026-09-20`
- Status: `READY_FOR_REVIEW`
- Modules: WeCom provider instruction handling, browser install callback, authorization recovery, redacted diagnostics, acceptance coverage
- Baseline commit/tag/release: MarketClaw v1.1.2 commit `e1664dd07e8386150667d95510413ad7937071a3`
- Result commit/PR/release: PR `#46`; result commit is the final PR head after this record update; no merge, release, or deployment

## Objective

Repair the provider installation-test failure without changing production directly. Close both official authorization paths, preserve signed browser state validation, report success only after authorization persistence completes, and make one-time authorization-code exchange recoverable across transaction failures. Keep tenant identity derived only from the verified CorpID authorization relation.

## Baseline Before Change

Production v1.1.2 returned `WECOM_INSTRUCTION_FAILED` after a verified provider instruction threw, but both instruction routes discarded the underlying error. The browser install callback validated state and cookie, then displayed `INSTALL_ACCEPTED` without exchanging or persisting the authorization. Read-only production evidence showed recent SuiteTicket receipt and no `WecomAuthorization`, target Enterprise, or partial authorization rows. The exact failing phase could not be recovered from historical logs.

Official protocol review confirmed two independent paths. Provider installation-test or marketplace authorization sends `create_auth` to the instruction callback and requires a prompt response; website-initiated authorization redirects the browser to the configured `redirect_uri` with `auth_code` and `state` and does not send the authorization-success notification. A 503 instruction response therefore cannot be assumed to continue through the browser callback.

## Changes

- The signed-state browser callback now performs the authorization exchange and persistence, redirects to `AUTHORIZED` only after completion, and redirects to `INSTALL_FAILED` on processing failure.
- The provider `create_auth` instruction remains an independent complete authorization path.
- Authorization persistence now stages verified CorpID-derived authorization and tenant records as `provisioning`, then creates the default BusinessPack and activates the authorization in a second transaction.
- Duplicate and concurrent callbacks share one operation. Successful exchange details are retained in memory for the authorization-code lifetime so an immediate first-transaction retry does not re-exchange the one-time code; a persisted `provisioning` record supports later completion without another exchange.
- Structured failure logs record correlation ID, route, instruction type, phase, and allowlisted error codes. They do not record callback XML, auth codes, CorpID, permanent codes, tokens, secrets, provider messages, or database messages.
- No schema, migration, authentication, tenant lookup, sales logic, production server, or digital-shop code changed.

## Experiments, Tests, and Performance Results

- `npm run test:wecom-third-party`: PASS. Covers independent callback paths, state rejection, success-after-persistence, concurrent deduplication, duplicate callbacks, exchange failure, stage failure recovery, commit failure recovery, existing authorization reuse, cancellation, tenant isolation, and log redaction.
- `npm run test:wecom-callback-protocol`: PASS.
- `npm run test:wecom-sidebar`: PASS.
- `npx tsc --noEmit`: PASS after the isolated worktree generated its Prisma Client.
- `npm run lint`: PASS; exact scope guard retained.
- `npm run test:scope-guard`: PASS.
- `npm run test:v1-auth-boundary`: PASS.
- `npm run build`: PASS; both instruction routes and the install callback are present in the production route set.
- Database-backed customer-context and tenant-isolation tests were not available locally because the isolated worktree has no `DATABASE_URL` and local Docker is not running; GitHub CI supplies an isolated PostgreSQL service for those tests.
- `npm run test:rc8-shared-host` passed the updated exact recovery scope and security patch contract after elevation; its later Windows fixture produced no further output for about ten minutes and was stopped. The complete Linux gate remains required in GitHub CI.
- GitHub PR #46 first-head CI: PASS, 10/10 (`build`, `typecheck`, `lint`, `shared-host release chain`, `prisma validate`, `database tenant isolation`, `security scan`, `Fast Sales acceptance`, `Deep contract safety`, and `release-gate`). The final documentation-only head reruns the same required checks.

## Success or Failure Analysis

The local fix closes the missing browser persistence step and preserves the provider instruction path instead of coupling the two. The staged status fails closed: OAuth still requires `active`, while a retry can finish a verified authorization after a later transaction fails. Recovery never searches Enterprise by display name and never returns an authorization success before the active state commits.

## Current Conclusion

The minimum local repair, targeted acceptance, and first-head GitHub CI pass. This does not prove the next real provider installation succeeds until a later authorized release is deployed and exercised through the actual provider entry point. Production remains unchanged in this task.

## Known Risks and Open Items

- Known risks: an application process restart after provider exchange but before the first staging transaction commits loses the in-memory exchange result; the provider must retry while the one-time code remains valid. Once staging commits, recovery is durable through the existing authorization row.
- Open items: complete repository gates, PR review, and CI; then use the established release process before real installation acceptance.
- Assumptions requiring confirmation: the provider retries a non-2xx installation instruction within the documented authorization-code validity period.

## Rollback Conditions and Procedure

Before release, rollback is reverting this PR. After a future authorized deployment, restore the last verified official image if callbacks, login, tenant identity, knowledge, sales core flow, or data integrity fail. Retain authorization data and backups; do not delete tenants or bindings as part of code rollback.

## Related Versions

- `WECOM_THIRD_PARTY_FIRST_AUTH_V1`
  - 关系：相同第三方应用授权、CorpID 绑定、OAuth 和租户隔离边界。
  - 原因：本次只修复其中未闭合的安装回调、恢复与可观测性，不改变原有身份模型。
- `V112_RELEASE_PREPARATION`
  - 关系：当前正式版本和固定制品基线。
  - 原因：确认生产基线为 v1.1.2，并限制本次不直接改服务器或扩大到管理后台、知识库、Sales 逻辑。
- `ENTERPRISE_KNOWLEDGE_MVP_V1`
  - 关系：当前租户知识能力和生产回归边界。
  - 原因：要求授权修复不得改变 KnowledgeSource、检索或租户隔离。

## Historical Records Actually Read

### Recent Versions

- `V112_RELEASE_PREPARATION` (`docs/version-history/2026-09-15-v112-release-preparation.md`)：恢复了固定 v1.1.2 制品、发布门禁和生产不可直接编辑的边界。
- `ADMIN_CONSOLE_V112` (`docs/version-history/2026-09-15-admin-console-v112.md`)：确认本次不修改已验收管理后台信息架构和视觉范围。
- `ENTERPRISE_KNOWLEDGE_MVP_V1` (`docs/version-history/2026-09-15-enterprise-knowledge-mvp-v1.md`)：确认知识库和 KnowledgeSource 逻辑必须保持不变。

### Relevant Historical Versions Followed

- `WECOM_THIRD_PARTY_FIRST_AUTH_V1` (`docs/version-history/2026-09-14-wecom-third-party-first-auth-v1.md`)：恢复了 Suite/CorpID/Enterprise 的服务端身份来源、永久码密文存储、取消授权和租户隔离约束。
- `docs/architecture/WECOM_THIRD_PARTY_APP_EVOLUTION_PLAN.md`：确认不扩展到事件平台、全量同步、企业微信聊天读取或新的租户模型。

## Historical Context Impact on Decisions

- 继续以受验证的 SuiteID 和 CorpID 建立唯一授权关系，不按企业名称查找或复用租户。
- `provisioning` 状态不能用于 OAuth 登录；只有完整事务完成后才切换为 `active`。
- 没有修改 Prisma schema、migration、管理后台、知识检索、Sales 核心流、部署拓扑或生产数据。

## Evidence

- `scripts/wecom-third-party-acceptance.js` — local recovery, duplicate, concurrency, state, tenant and redaction acceptance.
- `https://wdk-docs.github.io/wework-docs/server/basic/application-authorization/enterprise-authorized-application/` — website authorization redirect and state contract.
- `https://wdk-docs.github.io/wework-docs/server/basic/application-authorization/callback-notification/authorized-notification-event/` — provider `create_auth` notification and the absence of that notification for website-initiated authorization.
- `https://wdk-docs.github.io/wework-docs/provider-create-app/` — provider installation-test callback requirement.

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
