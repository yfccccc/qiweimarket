# ENTERPRISE_AI_OPERATIONS_V1

- Date: 2026-09-27
- Status: LOCAL_BUILD_DATABASE_BROWSER_AND_SCOPE_PASS_PENDING_RELEASE
- Modules: administrator AI service status, provider usage ledger, member/feature summaries, recent calls, server-side pricing snapshot
- Source baseline: `8631e97527a841e5c4684150bd49ea15d0fd1db0`
- Production baseline at start: `v1.1.9` / `6ff6de803f0c8fd2a2d354829ea3d02dcc72fbc8`

## Objective and fixed scope

Add one administrator area, “AI运营”, with only two tabs: AI service and usage/cost. Record every real call made through the current Volcengine Ark production adapter from this release onward. Preserve the existing provider, model, reasoning runtime, sales behavior, authentication, tenancy and WeCom code.

## Implementation

- Added an additive `AiUsageEvent` table. It stores the server-derived enterprise, member snapshot, role, feature, provider/model, provider-returned Token counts, latency, status, knowledge usage, operation source and actual operator.
- Token fields remain NULL with `tokenStatus=UNAVAILABLE` when the provider does not return usage. The UI renders `--`; it never invents zero or estimates Tokens from characters.
- Instrumented the existing Volcengine Ark adapter after each actual structured/text invocation. Sales routes establish an async server-side actor context; knowledge citation count is attached before the provider call.
- Added a replaceable server-side pricing snapshot for `doubao-seed-2-0-lite-260215`. It supports the official 0–32k, 32–128k and 128–256k input tiers, stores the selected input/output price and estimated CNY cost on each event, and never recalculates historical records.
- Pricing was verified on 2026-09-27 against the official Volcengine pricing page: `https://www.volcengine.com/docs/84458/1585097`. The current production model ID was cross-checked against the official model list.
- Added tenant-derived admin APIs for status and usage. No API accepts a client-selected tenant ID. API keys remain server-only; the response contains only `apiConfigured` and the text “已配置（仅服务端保存）”.
- Added `/admin/ai` to the existing administrator shell. Platform impersonation reuses the same selected-tenant context. Sales users remain denied.
- The usage page supports today, recent seven days and current month; enterprise, member and feature aggregates; and the latest 20 calls without prompt/customer text.

## Verification

- TypeScript and Prisma schema validation: PASS.
- Production Next build (Webpack) and existing Dockerfile build (Turbopack): PASS.
- All 20 migrations from an empty PostgreSQL 16 database: PASS.
- PostgreSQL AI ledger acceptance: available Token/cost snapshot, unavailable Token NULLs, platform impersonation attribution and A/B tenant filter PASS.
- AI operations contract: official tier selection, exact cost arithmetic, one ledger event per provider invocation, no secret response and additive migration PASS.
- Existing knowledge asset/MVP, production-provider contract, fast-sales and platform-impersonation unit regressions: PASS.
- Required-auth browser acceptance with real Next/Prisma containers: desktop, 320px, both tabs, current provider/model, summary/recent rows, no page overflow and sales denial PASS.
- Existing knowledge PostgreSQL/browser, platform impersonation browser/database, auth and tenant attack evidence from `8631e97` remains valid because those implementations are unchanged; the new table was additionally tested with a real A/B PostgreSQL query.

## Risk and rollback

The migration creates one table, three indexes and one restrictive enterprise foreign key. It contains no DROP, rename, destructive update, backfill or existing-row mutation. Application rollback is compatible while retaining the additive table. Production release still requires a fresh backup, unchanged three-record knowledge fingerprint, migration deployment, health check, one real AI call and production tenant/role smoke tests.

## Related Versions and history actually read

- `ENTERPRISE_KNOWLEDGE_ASSETS_V1`
  - Relationship: immediate source candidate and knowledge retrieval/citation authority.
  - Impact: preserve its additive migration, three production records and all local acceptance evidence.
- `V113_PRODUCTION_RELEASE`
  - Relationship: current provider/model/runtime and established Docker/Compose production path.
  - Impact: keep Volcengine Ark, `doubao-seed-2-0-lite-260215`, V3 and the existing deployment topology.
- `PLATFORM_ENTERPRISE_IMPERSONATION_V1`
  - Relationship: selected-tenant administrator identity authority.
  - Impact: derive AI reads from the server session and preserve platform actor attribution without creating an enterprise member.
- `ADMIN_CONSOLE_V112`
  - Relationship: existing administrator shell and visual system.
  - Impact: add one navigation entry and reuse the same responsive table/card patterns.
- `WECOM_SMART_REPLY_OAUTH_V1`
  - Relationship: current production WeCom baseline.
  - Impact: no WeCom source, authorization, toolbar or license configuration changes.
