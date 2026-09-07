# MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1

## Metadata

- Date: 2026-09-07
- Status: LOCAL_CANDIDATE; awaiting user visual confirmation.
- Baseline: `origin/main` at `aaabe7dc6b7ae794aba38fae922fd7f3c4e883d8`.
- Branch: `codex/marketclaw-main-aligned-candidate`.
- Accepted behavior reference: `2562dc744c75d81d44dfce2ebfe4dedefda19827`; reference commit unchanged.

## Goal, implementation and boundary

Reapply the accepted MarketClaw sales workflow to current main without merging,
rebasing or cherry-picking the old candidate. The candidate keeps current-main
authentication, tenant boundaries, Prisma pool controls and Content Supply Arsenal
lifecycle. It exposes only administrator and sales roles and the four sales entries:
智能回复、参谋部、武器库、跟进记录.

智能回复 now follows the accepted sequence: pasted customer message, three reply
drafts, one best material, collapsed additional relevant materials, next action and
collapsed evidence. Material copy is a complete customer-facing message. The advisor
owns the latest sales judgment and editable customer situation. An analysis creates
one follow-up item; reply-mode changes and repeated copies update that item. Follow-up
cards show the item summary, customer concern, handling, next step and status, while
raw message, final reply and copied materials stay in details. Customer selection is
manual. The product does not read full chat history, identify an external contact,
send messages or connect session archive.

Standalone BusinessPack Studio, its API/component, fixed CNAS sidebar pages, Project
Arena-only runtime files, fixtures and acceptance scripts were removed after a runtime
reference audit. Current-main Content Supply integration and ordinary BusinessPack,
customer, Arsenal, authentication, tenant and reasoning capabilities remain. Existing
schema and migrations remain unchanged; no dependency or deployment file changed.

## Verification and evidence

The candidate was migrated and seeded in a fresh local PostgreSQL 17 PGDATA listening
on 127.0.0.1:55434. Browser acceptance ran on 127.0.0.1:3216. Administrator and sales
test entry, sales denial from admin, customer A quotation and customer B quality flows,
three reply modes, best/additional material clipboard copy, customer situation save,
A→B→A isolation, one-session record deduplication, compact record details and
390/430/1440 layouts passed. A separate required-auth browser matrix used two synthetic
enterprise IDs and four independent accounts; every reverse customer/page/API access
returned 404 and all fixtures were removed.

TypeScript, customer context, local loop, internal metadata, API tenant contract,
authentication, BusinessPack grounding, static and database tenant attacks, content
supply regression and production build passed. Screenshots and result files stay
outside Git. Seed counts returned to Enterprise 1, User 3, Customer 7, BattleRecord 0,
ArsenalItem 16 and BusinessPack 3. No GitHub, server or production operation occurred.

## Related Versions (originals read, not inferred from the index)

1. `CONTENT_SUPPLY_TO_MARKETCLAW_NONPROD_INTEGRATION_V1` — retain signed intake,
   explicit review/copy lifecycle, current-main tenant boundaries and pool discipline.
2. `RC13_LEGACY_POOL_CAPACITY_GOVERNANCE_V1` — preserve the current connection budget
   and keep this isolated local QA environment outside production topology.
3. `RC13_PRISMA_CONNECTION_EXHAUSTION_REPAIR_V1` — preserve the Prisma singleton and
   bounded datasource settings.
4. `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1` — retain existing BusinessPack
   schema/migrations while removing only the standalone Studio/Arena product surface.
5. `COMMERCIAL_READINESS_SPRINT_V1` — preserve ADMIN/SALES login, tenant-safe customer
   context and manual-send boundaries.

## Rollback / unfinished / unique next action

The old accepted reference and latest-main baseline are unchanged, so this local branch
can be discarded without touching either line. The only next action is user visual
confirmation of the running 3216 candidate. No push, PR, merge, tag, release, server
connection or deployment is authorized.
