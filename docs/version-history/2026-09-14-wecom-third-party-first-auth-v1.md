# WECOM_THIRD_PARTY_FIRST_AUTH_V1

## Metadata

- Version ID: `WECOM_THIRD_PARTY_FIRST_AUTH_V1`
- Date: `2026-09-14`
- Status: `LOCAL_PASS_RELEASE_PRECHECK_COMPLETE`
- Modules: WeCom encrypted callback, Suite token, enterprise authorization, employee OAuth, JS-SDK customer context, tenant binding, local acceptance
- Baseline commit/tag/release: MarketClaw v1.0.1 commit `516ceb2c318f54e6c678bfff9cf5b88e8abc47c7`
- Result commit/PR/release: `PENDING`; local working tree only, no push, merge, release, deployment, production database or WeCom administration change

## Objective

Implement only the minimum existing third-party SaaS application chain required before the first real enterprise authorization: authenticated SuiteTicket persistence, Suite access tokens, authorization installation and lifecycle, one durable `suiteId + corpId -> enterpriseId` relation, trusted employee OAuth, and a single external-contact sidebar context. The work excludes address-book sync, bulk external-contact sync, chat archive, automatic sending, groups, billing, a SaaS management platform, and unrelated infrastructure.

## Baseline Before Change

The v1.0.1 candidate had authenticated AES callback envelope verification and a tenant-scoped `Customer.wecomExternalUserId` lookup, but callbacks acknowledged and discarded SuiteTicket, no third-party authorization tables existed, employee identity was not exchanged through WeCom, and the sidebar adapter stayed in manual demo mode. Existing password sessions, ADMIN/SALES roles, BusinessPack isolation, manual customer-message copy, manual reply sending, current production and recovery state were retained.

## Changes

- Added dedicated `WecomSuiteCredential`, `WecomAuthorization`, and `WecomEmployeeBinding` tables with compound uniqueness and foreign keys that reject cross-enterprise employee bindings.
- Added AES-256-GCM storage for SuiteTicket and permanentCode. SuiteSecret, access tokens and JS tickets stay server-side and are never logged or persisted as plaintext.
- Added SuiteTicket receiver/SuiteID validation, timestamp-aware duplicate handling, Suite token caching with early refresh and one in-flight refresh per token key, and explicit provider failures.
- Added installation state validation, `auth_code` exchange, first-enterprise creation using the authorized corporation name, installer administrator binding, idempotent reauthorization, `change_auth`, and data-preserving `cancel_auth`.
- Added third-party employee OAuth. CorpID and UserID come only from `getuserinfo3rd`; active authorization and compound employee binding must agree before an existing MarketClaw session is created.
- Added an ADMIN-only employee binding action whose CorpID is derived from the signed-in administrator's active authorization; the client cannot choose an Enterprise or CorpID.
- Added the official `@wecom/jssdk` browser adapter, server-side config/agent signatures, single-contact context, tenant-scoped customer lookup, and an explicit unmatched/manual path. Group context, chat content and automatic sending remain absent.
- Added `/wecom` as the formal employee entry and documented the exact production Basic Auth allowlist as a plan only.

## Experiments, Tests, and Performance Results

- `npm run test:wecom-third-party`: PASS against synthetic provider responses and an isolated PostgreSQL 17 database; all ten requested acceptance markers passed.
- `npm run test:wecom-callback-protocol`: PASS.
- `npm run test:wecom-sidebar`: PASS.
- `npm run test:v1-auth-boundary`: PASS.
- `npm run test:customer-context`: PASS.
- `npm run test:rc-multi-tenant-isolation`: PASS with zero residue.
- `npm run test:database-tenant-attack`: PASS with zero residue.
- `npm run test:commercial-readiness`: PASS.
- `npx tsc --noEmit`: PASS.
- `prisma validate`: PASS; all migrations, including `20260914090000_wecom_third_party_authorization`, applied successfully to local `marketclaw_main_aligned_qa_acceptance` on `127.0.0.1:55433`.
- `npm run build`: PASS; all install, callback, OAuth, signature, admin-binding and formal entry routes were included.
- Existing full release regression did not complete. It passed preflight, TypeScript, scope guard, Prisma validation, auth-mode and CNAS before `test:business-pack-grounding` attempted a remote provider call because the preflight needed a synthetic provider credential. Re-running the same three failed tests offline against both this candidate and a clean isolated worktree at exact production commit `516ceb2c318f54e6c678bfff9cf5b88e8abc47c7` produced identical failures: `business-pack-grounding` expects removed copy “完整说明，不含内部分析”, `product-parity` expects “企业微信侧边栏作战台”, and `local-loop` expects “下一步怎么做”. Therefore `BASELINE_SAME_FAILURE=true`, `PRE_EXISTING_FAILURE_COUNT=3`, and `NEW_REGRESSION_COUNT=0`; the assertions were not changed or skipped.
- Current official WeCom contracts were rechecked. Provider calls now use `service/v2/get_permanent_code`, `service/v2/get_auth_info`, and `service/auth/getuserinfo3rd`; the protocol-only correction passed the third-party authorization acceptance, TypeScript and production build.

No real SuiteSecret, token, EncodingAESKey, SuiteTicket, permanentCode, CorpID, UserID or externalUserId was used or recorded.

## Success or Failure Analysis

The requested third-party authorization boundaries pass because every tenant selection is derived server-side from a verified Suite callback or trusted OAuth exchange, durable authorization uses compound database keys, cancellation blocks later token and login use without deleting customer data, and JS-SDK customer lookup always includes the authenticated Enterprise. Full repository regression remains blocked by existing baseline assertions and an offline-provider mismatch; those failures do not originate in the changed files and were not expanded into this task.

## Current Conclusion

The local minimum third-party authorization implementation, isolated database contracts and release precheck are complete. SuiteSecret, callback token and EncodingAESKey rotation is administrator-confirmed complete; no real value was provided to or recorded by the repository. It is ready for the GitHub release gate. It is not yet ready for 原配精材 to authorize because the new code, migration, protected production environment values, formal `/wecom` application home and narrow shared-edge Basic Auth exceptions do not exist in production, and no real WeCom callback/OAuth/JS-SDK round trip has occurred.

## Known Risks and Open Items

- Known risks: WeCom's real provider responses, callback timing, OAuth client behavior and JS-SDK permissions still require verification after credential rotation in the test application; the repository-wide regression baseline has three unrelated stale assertions.
- Open items: complete the GitHub release gate; generate `WECOM_CREDENTIAL_ENCRYPTION_KEY` only inside the protected production configuration workflow; securely configure the already-rotated administrator-held credentials during an approved deployment; configure application home as `https://market.zhengmu.cn/wecom`; apply the reviewed Basic Auth allowlist; then authorize 原配精材 and bind 2–5 sales users.
- Assumptions requiring confirmation: the existing test application's interface permissions include the third-party employee identity API and external-contact JS-SDK capability.

## Rollback Conditions and Procedure

Before any deployment, rollback is deletion of the local working-tree changes only. After a future deployment, rollback must stop using the new callbacks, restore the last verified v1.0.1 image and route configuration, and retain the three new authorization tables until an explicit data-deletion authorization exists. Never delete Enterprise or customer data on `cancel_auth` or rollback.

## Related Versions

- `MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1`
  - 关系：相同 sales workspace、tenant identity 和 manual-send product boundary。
  - 原因：要求复用现有 session、ADMIN/SALES、BusinessPack 与 Enterprise isolation，不重建账户或业务流。
- `COMMERCIAL_READINESS_SPRINT_V1`
  - 关系：受控商业试点与真实 WeCom 验证前置边界。
  - 原因：明确自动测试不能替代真实管理员授权、回调和客户发送验收。
- `WECOM_THIRD_PARTY_APP_EVOLUTION_PLAN`
  - 关系：相同 Suite credential、authorization、OAuth 和 tenant safety model。
  - 原因：其原有 direct-tenant route 被本轮用户明确决策替代；其中 secret custody、CorpID semantics、revocation 和 isolation requirements 继续适用。
- `SALES_ASSISTANT_POLISH_V1`
  - 关系：最近正式产品交互基线。
  - 原因：保持客户判断、回复、资料、下一步和跟进记录闭环，不做 UI 重构。

## Historical Records Actually Read

### Recent Versions

- `SALES_ASSISTANT_POLISH_V1` (`docs/version-history/2026-09-12-sales-assistant-polish-v1.md`)：保持已验收销售闭环与手工发送边界。
- `NEXT_SHARP_SECURITY_PATCH_V1` (`docs/version-history/2026-09-09-next-sharp-security-patch-v1.md`)：不改变既有依赖和生产安全修补，仅增加所需官方 SDK 的固定版本。
- `TOPOLOGY_RECOVERY_CHAIN_V1` (`docs/version-history/2026-09-09-topology-recovery-chain-v1.md`)：本轮不接触生产拓扑、恢复链、镜像或共享边缘实际配置。

### Relevant Historical Versions Followed

- `MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1`：复用了当前 Enterprise/User/Customer/BusinessPack/session 边界。
- `COMMERCIAL_READINESS_SPRINT_V1`：将真实 WeCom 验证保留为后续外部验收，未用合成测试冒充上线。
- `docs/architecture/WECOM_THIRD_PARTY_APP_EVOLUTION_PLAN.md`：保留其 credential/tenant/lifecycle safety constraints；路线选择以本轮明确用户授权为准。

## Historical Context Impact on Decisions

- 没有建立新账户、租户或权限架构；授权关系只引用现有 Enterprise/User。
- 没有改变客户原话复制、回复人工发送和一次分析到跟进记录的产品闭环。
- 没有触碰生产、恢复点、共享主机拓扑或真实配置。
- 没有实现历史计划中的事件平台、全量同步、计费或商业后台。

## Evidence

- `scripts/wecom-third-party-acceptance.js` — requested ten-marker acceptance, encryption, concurrent token refresh and live isolated PostgreSQL constraints.
- `scripts/wecom-callback-protocol-acceptance.js` — callback signature/AES/receiver boundary.
- `scripts/wecom-sidebar-acceptance.js` — official SDK single-contact and manual fallback boundary.
- Production Basic Auth allowlist plan — local deployment plan only; no production configuration was changed.

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
