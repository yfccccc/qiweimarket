# Enterprise Operation Config V1.1 — Whole-Wood BusinessPack V1

## Version Identity

- Version ID: `ENTERPRISE_OPERATION_CONFIG_V11_WHOLE_WOOD_BUSINESSPACK_V1`
- Application version: `v1.2.2`
- Date: `2026-09-27`
- Status: `LOCAL_BUILD_DATABASE_BROWSER_AND_SCOPE_PASS_PENDING_GITHUB_AND_RELEASE`
- Author: `Codex`
- Objective: turn the empty enterprise operation configuration into an industry-template initialization system, beginning with `整木行业 BusinessPack 1.0`.
- Production baseline: `v1.2.1` / `67e1b236eb76dc40b459fbc5248ef50740c5a834`
- Candidate commit: recorded after the release commit is created.

## Product Outcome

- `/admin/materials` remains the enterprise operation configuration entry.
- An empty enterprise can select `整木定制` and initialize one tenant-owned copy containing 6 customer categories, 8 customer tags, the 7-stage whole-wood sales model, 12 communication rules and 20 sales-solution weapons.
- Initialization is atomic, concurrency-serialized, non-overwriting and idempotent. Enterprises with any existing operation configuration receive a conflict rather than an automatic merge.
- Template content is copied into the existing tenant-scoped models and remains editable by enterprise administrators.
- Sales weapons now carry structured audience, scenario, customer material, talk track, next action and knowledge-reference data in the existing `ArsenalItem.contentJson` extension surface.
- Authorized sales members can browse the enterprise weapon library and copy approved customer-facing talk tracks through a read-only, server-tenant-derived endpoint. They still cannot modify enterprise configuration.
- The server-only AI operation-context reader exposes stages, tags, rules and structured weapons. This release does not connect or change the current AI runtime chain.

## CHANGE_SCOPE

- Industry content and structure: `lib/business-pack/whole-wood-v1.ts`, `lib/arsenal-solution.ts`, `lib/enterprise-operation-config.ts`.
- Administrator initialization and editing: `app/api/admin/operation-config/route.ts`, `/admin/materials` pages/components and `app/admin/admin.css`.
- Sales read-only consumption: `app/api/sales/arsenal/route.ts`, `components/wecom-sales-workspace.tsx`, plus the existing desktop Arsenal presentation mapping.
- Contracts and acceptance: enterprise operation config static, fixture, browser and database verification scripts.
- Release/status records: this record, the V1.0 production closeout and the version index.
- Authentication, session creation, roles, permission evaluation, tenant identity derivation, WeCom authorization, AI provider/runtime, customer data model, proxy configuration and deployment topology were not changed.
- No incidental refactor, dependency upgrade, database redesign or unrelated feature was included.

## DATABASE_CHANGE

- `ADD`: none.
- `MODIFY`: none.
- `DELETE`: none.
- Migration count remains 21. No new migration was created and no existing migration was edited or replayed in production.
- Template installation creates tenant-owned business records only after an administrator explicitly initializes the template. It reuses existing tables and the allowed `ArsenalItem.contentJson` extension field.
- Production backup and rollback remain required before deployment even though this release has no schema migration.

## Local Acceptance

- TypeScript: PASS.
- Production build: PASS with Next.js 16.3.3 Webpack path; the temporary shared dependency junction is incompatible with Turbopack but does not affect the immutable release build environment.
- Static contract: PASS, including 6/8/7/12/20 template counts, 20 customer-sendable talk tracks, unchanged AI call chain, unchanged WeCom runtime and server-derived tenant boundary.
- Real local PostgreSQL: PASS on a dedicated `mc_operation_config_v11_*` database with all 21 migrations.
- Real browser: PASS for administrator initialization, repeat idempotency, category/stage/rule/weapon editing, sales read-only weapon access and talk-track use, sales admin denial, forged tenant rejection, desktop and 320px layouts.
- Database verification: PASS for persisted 6 categories, 8 tags, 7 stages, 12 rules and 20 weapons; structured fields persisted; an independent tenant sentinel remained present and invisible to the tested enterprise.
- Existing multi-tenant isolation regression: PASS, cross-tenant leakage 0 and residual fixture rows 0.
- Visual inspection: PASS for the administrator template summary at 1440px and the sales weapon library at 390px.
- The task-started local PostgreSQL instance was stopped. The dedicated `mc_operation_config_v11_20260927` acceptance database remains in that stopped local instance because database deletion was not authorized; it contains synthetic test data only and is a pending cleanup item.
- The legacy `test:auth-mode` child server could not run under the temporary out-of-root dependency junction because it hardcodes Turbopack; its source and production-mode guards passed, and real role HTTP behavior was covered by the browser flow.
- Two older baseline tests remain incompatible with the v1.2.1 architecture or their own database-name whitelist; neither failure intersects a changed file or invalidates the dedicated V1.1 acceptance.

## Release and Rollback Plan

- Release target: `v1.2.2`, built once from the audited Git commit and transferred as an immutable OCI image.
- Production preflight must re-confirm v1.2.1 identity, 21/21 successful migrations, database capacity, active/rollback topology and sufficient disk.
- Deployment must not run any migration command because this release has no migration.
- Immediate rollback target: verified v1.2.1 production image and port, with a fresh pre-deployment backup/snapshot.
- Production acceptance must exercise real administrator template initialization, real sales read-only access, role denial, tenant-spoof rejection, health/build identity and final topology.

## Required Final Fields

- `VERSION=PENDING_DEPLOYMENT`
- `COMMIT=PENDING_RELEASE_COMMIT`
- `DEPLOY_STATUS=NOT_STARTED`
- `BUSINESSPACK_STATUS=LOCAL_PASS`
- `TEMPLATE_INIT_STATUS=LOCAL_PASS`
- `ROLE_PERMISSION_STATUS=LOCAL_PASS`
- `TENANT_ISOLATION_STATUS=LOCAL_PASS`
- `PRODUCTION_STATUS=PENDING`
- `FINAL_ACCEPTANCE_STATUS=PENDING_PRODUCTION_ACCEPTANCE`
