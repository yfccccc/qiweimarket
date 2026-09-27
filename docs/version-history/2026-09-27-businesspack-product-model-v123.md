# MarketClaw BusinessPack Product Model V1.2.3

## Metadata

- Version ID: `BUSINESSPACK_PRODUCT_MODEL_V123`
- Application version: `v1.2.3`
- Date: `2026-09-27`
- Status: `LOCAL_BUILD_DATABASE_BROWSER_AND_SCOPE_PASS_PENDING_GITHUB_AND_RELEASE`
- Modules: whole-wood BusinessPack template, enterprise operation configuration, customer advancement stages, sales read-only stages and weapons.
- Baseline commit/tag/release: `v1.2.2` / `ffc2e9707c858316b7394deab6097fa6ea0df2bc`.
- Result commit/PR/release: `PENDING`.
- Author: `Codex`.

## Objective

Rename the product concept from sales stages to customer advancement stages, expose the eight required stage fields, and make the distinction between the immutable whole-wood industry template and each tenant-owned enterprise instance explicit. Preserve login, authorization architecture, tenant isolation, the database schema and the existing modules.

## Baseline Before Change

- Production runs `v1.2.2` and has one initialized tenant-owned whole-wood BusinessPack instance containing 6 categories, 8 tags, 7 stages, 12 communication rules and 20 weapons.
- The application already copies the template into tenant-scoped tables atomically and refuses to mix a template into non-empty configuration.
- The seven stage codes and weapon relations already existed. The labels and product-facing field semantics still used the V1.1 sales-stage model.
- Sales could browse authorized weapons but could not read the enterprise advancement-stage model as a separate read-only surface.

## Changes

- Updated the immutable `整木行业 BusinessPack 1.0` template to the seven customer advancement stages: 认识客户、了解需求、认可价值、沟通方案、开始合作、持续合作、长期经营. Existing stable stage codes remain unchanged.
- Reused existing `StageOption` fields without schema change: name=`label`, code=`value`, stage goal=`goal`, customer status description=`description`, key actions=`recommendedActions`, completion criteria=`aiRules`; recommended weapons and next stage are derived from same-tenant relations and order.
- The administrator API now returns industry-template definitions separately from tenant-owned stage instances. Administrator changes mutate only the enterprise instance and cannot alter the application template.
- Administrator UI exposes all eight required fields, immutable post-create stage codes, stage ordering, enable/disable and associated weapons.
- Sales read-only API and workspace expose enabled enterprise advancement stages, their next stage and authorized recommended weapons. Sales still has no operation-configuration write route.
- Recommended analysis materials now include structured weapon fields and the applicable advancement-stage identity.
- Updated static, database and real-browser acceptance for the new product model and separation contract.
- Authentication, role architecture, tenant derivation, WeCom authorization, AI provider chain, database schema, migrations, dependencies and deployment topology were not changed.

## CHANGE_SCOPE

- Product template and instance DTO: `lib/business-pack/whole-wood-v1.ts`, `lib/enterprise-operation-config.ts`.
- Administrator operation configuration: `app/admin/materials/page.tsx`, `app/api/admin/operation-config/route.ts`, `components/admin/operation-config/*`.
- Sales read-only use: `app/api/sales/arsenal/route.ts`, `app/api/sales/analyze/route.ts`, `components/wecom-sales-workspace.tsx`.
- Acceptance and release records: `scripts/enterprise-operation-config-*`, this record and `docs/version-history/INDEX.md`.
- Release gate maintenance: `scripts/scope-guard.js` adds six already-committed shared-host production records to the existing exact-path Nginx documentation exception after the gate exposed its stale whitelist. The forbidden keywords and application-code policy are unchanged.
- Incidental refactor or unrelated development: none.

## DATABASE_CHANGE

- `ADD`: none.
- `MODIFY`: no schema or migration; production acceptance will update only the current enterprise's seven existing stage business rows through the authenticated administrator API so the existing instance adopts the requested V1.2.3 labels and field content.
- `DELETE`: none.
- Migration count remains 21. No migration file was added, edited or scheduled for production execution.
- The production data update is non-destructive, tenant-scoped and reversible from the required pre-deployment database backup or by restoring the previous seven field values.

## Experiments, Tests, and Performance Results

- `npx tsc --noEmit`: PASS.
- Scope guard: PASS with command-local Git safe-directory context; the initial run was blocked only by the local repository ownership check.
- Scope-guard regression: PASS after the exact-path historical-record whitelist repair; forbidden content outside approved paths remains rejected.
- Static operation-config contract: PASS, including template counts, customer-sendable scripts, tenant-bound API, unchanged AI call chain and unchanged WeCom runtime.
- Production build: PASS with Next.js 16.3.3 Webpack. Turbopack rejected the temporary out-of-root dependency junction; the project source and immutable container build inputs were not changed.
- Fresh local PostgreSQL acceptance: PASS. A task-owned synthetic database received the current 21 migrations once, was seeded only under `AUTH_MODE=test`, and was deleted after acceptance. The local PostgreSQL process was stopped afterward.
- Real browser acceptance: PASS for template initialization and idempotency, 6/8/7/12/20 counts, template/instance separation after an enterprise edit, all eight stage fields, category/rule/weapon editing, sales read-only stages and weapons, sales administrator denial, forged-tenant rejection, desktop and 320px layout.
- Database verification: PASS for the seven stable codes, all required persisted stage values, structured weapons and independent-tenant sentinel preservation.

## Success or Failure Analysis

The minimal-change path succeeded because the existing tenant-owned `StageOption` model and same-tenant `ArsenalItem.relatedStageId` relation already represent the required data. Derived fields avoid a migration and preserve weapon links. The template/instance contract is proven by modifying the tenant stage goal in a real browser session and verifying that the separately returned template goal remains unchanged.

## Current Conclusion

The V1.2.3 source is locally release-ready. It does not yet imply GitHub/CI success or production acceptance until the exact committed artifact is audited, approved, deployed and exercised with real production identities.

## Known Risks and Open Items

- Known risks: the existing production tenant instance contains V1.2.2 stage labels and requires one authenticated, tenant-scoped seven-row content update after deployment; it must not be implemented as automatic template synchronization.
- Open items: Git commit/push, CI/release gate, immutable image build, production backup/preflight, deployment and production acceptance.
- Assumptions requiring confirmation: none.

## Rollback Conditions and Procedure

- Roll back if health/build identity fails, any role or tenant boundary differs, customer-stage or recommended-weapon reads fail, or the production data update changes rows outside the intended enterprise and seven stage codes.
- Switch traffic back to verified `v1.2.2`, keep its exact image running, and restore the pre-deployment database backup only if the seven-row business-data update cannot be safely reversed in place.
- No schema rollback is required because this release adds no migration.

## Related Versions

- `ENTERPRISE_OPERATION_CONFIG_V11_WHOLE_WOOD_BUSINESSPACK_V1`
  - 关系：直接产品与回滚基线。
  - 原因：规定了 6/8/7/12/20 初始化、原子复制、销售只读及当前生产 `v1.2.2` 事实。
- `ENTERPRISE_OPERATION_CONFIG_V1`
  - 关系：相同企业配置模型与数据库基础。
  - 原因：确认现有 additive schema、管理员写边界和生产迁移状态，不得重构或重放 migration。
- `PLATFORM_ENTERPRISE_IMPERSONATION_V1`
  - 关系：管理员代管与审计兼容性。
  - 原因：企业配置写操作必须继续使用服务端租户身份并记录既有审计。
- `ADMIN_CONSOLE_V112`
  - 关系：管理后台 UI 兼容性。
  - 原因：要求复用现有后台壳层、路由和设计语言。
- `MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1`
  - 关系：销售工作区兼容性。
  - 原因：销售推荐和人工发送边界不得因新增阶段读取而改变。
- `CONTENT_SUPPLY_TO_MARKETCLAW_NONPROD_INTEGRATION_V1`
  - 关系：Arsenal 来源资产权限兼容。
  - 原因：来源资产仍只读并沿用人工授权流程。
- `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1`
  - 关系：BusinessPack 数据形状兼容。
  - 原因：禁止把新模板元数据写入受保护的 `BusinessPack.configJson` 形状。

## Historical Records Actually Read

### Recent Versions

- `ENTERPRISE_OPERATION_CONFIG_V11_WHOLE_WOOD_BUSINESSPACK_V1` — `docs/version-history/2026-09-27-enterprise-operation-config-v11-whole-wood-businesspack-v1.md`: recovered the production baseline, initialization and rollback facts.
- `ENTERPRISE_OPERATION_CONFIG_V1` — `docs/version-history/2026-09-27-enterprise-operation-config-v1.md`: recovered schema, migration and role/tenant boundaries.
- `ENTERPRISE_AI_OPERATIONS_V1` — `docs/version-history/2026-09-27-enterprise-ai-operations-v1.md`: confirmed that AI operation context remains a server-only preparation surface and the provider chain is out of scope.

### Relevant Historical Versions Followed

- `PLATFORM_ENTERPRISE_IMPERSONATION_V1` — `docs/version-history/2026-09-26-platform-enterprise-impersonation-v1.md`: preserved audited, server-derived enterprise writes.
- `ADMIN_CONSOLE_V112` — `docs/version-history/2026-09-15-admin-console-v112.md`: preserved admin shell and interaction language.
- `MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1` — `docs/version-history/2026-09-07-main-aligned-sales-workspace-candidate-v1.md`: preserved sales workflow and manual-send boundaries.
- `CONTENT_SUPPLY_TO_MARKETCLAW_NONPROD_INTEGRATION_V1` — `docs/version-history/2026-09-03-content-supply-arsenal-nonprod-integration-v1.md`: preserved source-asset read-only authorization.
- `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1` — `docs/version-history/2026-09-02-rc13-businesspack-fixture-shape-surgical-repair-v1.md`: preserved BusinessPack JSON compatibility.

## Historical Context Impact on Decisions

- V1.2.2 already copies immutable template constants to enterprise rows, so this release exposes the separation rather than adding a second template datastore.
- The V1.2.1 operation schema already has all persistent stage fields and same-tenant weapon relations, so no migration or database redesign is justified.
- Platform impersonation and tenant history require every read/write filter to continue deriving `enterpriseId` on the server; client tenant identifiers remain rejected.
- Sales and content-supply history require recommendation display to respect existing published/source authorization and never add a sales mutation route.
- The BusinessPack shape repair forbids using `BusinessPack.configJson` as an ungoverned template-instance marker.

## Evidence

- Local command output in this task: type check, scope guard, static acceptance, production build, 21-migration fresh database, fixture verification and real browser acceptance.
- Production evidence: pending deployment.

## Index Update

- `docs/version-history/INDEX.md` updated: `true`.
