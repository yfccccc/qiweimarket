# MarketClaw Enterprise Knowledge MVP Acceptance

- Date: 2026-09-15
- Branch: `codex/knowledge-mvp`
- Status: PASS
- Production touched: no
- Database migration added: no
- Feature flag: `MARKETCLAW_KNOWLEDGE_MVP_ENABLED=false` by default

## Objective

Prove one bounded flow: an administrator uploads one TXT/Markdown enterprise source, the existing `KnowledgeSource` model stores it under the authenticated enterprise, and an intelligent reply reads the source and displays its citation.

## Required scenario

- Source name: `原配精材工艺介绍`
- Source content: `原配精材采用三阶九法：\n一阶选材、二阶稳定、三阶精配。`
- Customer question: `你们原木板材为什么稳定？`
- Observed reply prefix: `根据《原配精材工艺介绍》`
- Observed citation: `资料：《原配精材工艺介绍》` / `位置：第2段`

## Acceptance results

| Item | Result | Evidence |
| --- | --- | --- |
| Upload test | PASS | Real local browser used the administrator knowledge entry and uploaded the Markdown fixture; paste, TXT, Markdown, UTF-8, empty, type and 256KB boundaries are covered by the permanent acceptance script. |
| Database write test | PASS | Real isolated PostgreSQL stored `normalizedText`, SHA-256 `contentHash`, internal `storageRef`, authenticated `enterpriseId`, and `lifecycle=imported`; duplicate content was rejected. |
| Retrieval test | PASS | The required question selected the source's second paragraph; deterministic retrieval returns at most three sources. |
| Citation display test | PASS | Real browser reply began with the required source attribution and rendered the source name and paragraph location. |
| Enterprise isolation test | PASS | Real PostgreSQL and permanent tests confirmed tenant A cannot retrieve tenant B's source. The API rejects a client-supplied `enterpriseId`. |

## Verification

- `npm run test:knowledge-mvp`: PASS.
- `npm run test:knowledge-mvp:postgres`: PASS against isolated PostgreSQL.
- `npm run test:knowledge-mvp:browser`: PASS against an isolated local Next.js and PostgreSQL environment.
- `npm run build`: PASS.
- `npx tsc --noEmit`: PASS.
- `npm run lint`: PASS after supplying a process-local Git safe-directory value; no global Git configuration changed.
- `npm run test:approved-source-gap`: PASS.
- `npm run test:customer-context`: PASS with the isolated database.
- `npm run test:pilot-p0-factual-grounding`: PASS.
- `npm run test:fast-sales`: PASS.
- `npm run test:visible-output-metadata`: PASS.

Two unrelated existing assertions remain red on this working baseline and were not changed: `test:business-pack-grounding` expects the removed UI phrase `完整说明，不含内部分析`, and `test:p0-internal-metadata` rejects an existing reply beginning with `理解，`. Both failures occur outside the Knowledge MVP additions. The BusinessPack scenario and isolation assertions ran successfully before its stale static UI assertion.

The first browser attempts did not exercise the product: one lacked Playwright's bundled browser, and one used production-mode `next start`, whose authentication gate correctly rejects test mode. The final browser run reused installed Chrome and the repository's local development mode. The excluded WeCom signature call returned unavailable in local QA and did not affect the web administrator/sales flow.

## Boundaries and rollback

No PDF, OCR, vector database, synchronization, new service, WeCom integration, schema migration, production deployment, or production database write was added. With the feature flag absent or false, the administrator entry is hidden and the reply path performs no knowledge query. Rollback is the branch changes plus disabling the flag; existing v1.1.0 remains unchanged.
