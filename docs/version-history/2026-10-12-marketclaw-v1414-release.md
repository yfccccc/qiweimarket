# MARKETCLAW_V1414_RELEASE_CANDIDATE

- Date/author: 2026-10-12 / Codex.
- Status: PREPARED_PENDING_EXPLICIT_V1414_RELEASE_APPROVAL. No push, tag, build or deployment.
- Objective: deliver accepted actual-page Ark/knowledge fix, with no further development.
- Production observed: v1.4.13 / c23548013c7e976440a9d3fe9e4c5870ca025399 / healthy / image sha256:829581614ebedd02c42d8dc180d5301daae61dc822867bc365d382adc1904d93.
- Frozen application: 243ae9a75ed7ac14f30b5f16b164722010d46f52.

## CHANGE_SCOPE

Four accepted runtime files, four related tests, acceptance record, version index, this record and three existing gate/profile files. Exact 14 paths:

- .github/workflows/v1-release-gate.yml
- app/api/sales/analyze/route.ts
- docs/version-history/2026-10-12-marketclaw-v1414-release.md
- docs/version-history/2026-10-12-reply-page-fallback-fix.md
- docs/version-history/INDEX.md
- lib/ai/fast-sales-runtime.ts
- lib/battle-store.ts
- lib/knowledge/knowledge-mvp.ts
- scripts/fast-sales-compound-question.test.js
- scripts/knowledge-faq-retrieval.test.js
- scripts/smart-reply-v131-acceptance.js
- scripts/wecom-p0-release-scope.js
- scripts/wecom-p0-release-scope.test.js
- scripts/wecom-sales-p0-faults.test.js

- Runtime: compound-question validation, complete FAQ retrieval and grounded three-level Ark output; existing HTTP503 AI_UNAVAILABLE replaces generic rule recommendations on failure.
- DATABASE_CHANGE=NONE. No schema, migration, permissions, customer data, model configuration, UI, OAuth, DataZone, dependencies or deployment-script changes. Successful API contract unchanged.
- Incidental refactoring/unrelated development=NONE. Dirty import scripts and prior release closeout excluded.

## Validation and release boundary

- Reuse accepted original-page real Ark runs: both questions, all three replies/switches, FAQ024 and FAQ001/002 citations PASS. Existing 18 focused tests and TypeScript PASS. Evidence: docs/acceptance/reply-page-final-results.json and accompanying original call record. No repeat model calls or local environment startup.
- Explicit v1.4.14 approval still required. Then reuse GitHub PR/Release Gate, single official build, existing server backup/restore verification and deployment. Preserve v1.4.13 image/environment and verified backup.
- Production acceptance pending: authenticated original page, freshly click Generate for both questions and inspect new three-level replies/citations. Historical replies do not count. No customer message sending.
- DEPLOY_STATUS=NOT_DEPLOYED; VERSION=v1.4.13; COMMIT=c23548013c7e976440a9d3fe9e4c5870ca025399; HEALTH_STATUS=healthy; ROLLBACK_READY=VERIFY_V1413_BEFORE_DEPLOY; SCOPE_AUDIT=EXACT_14_FILES; REGRESSION_STATUS=LOCAL_REAL_PAGE_ARK_PASS; BLOCKER=EXPLICIT_V1414_RELEASE_APPROVAL_PENDING.

## Related Versions / original records consulted

- 2026-10-12-reply-page-fallback-fix.md: accepted four-file repair, actual-page evidence and cleanup; runtime frozen.
- 2026-10-12-marketclaw-v1413-release.json: production baseline, original release procedure and next rollback target.
- 2026-10-11-marketclaw-v1412-release.md and 2026-10-11-mobile-reply-levels-restored.md: retain accepted UI and three-level behavior.
