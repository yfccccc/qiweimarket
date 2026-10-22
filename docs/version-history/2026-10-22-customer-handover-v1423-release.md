# CUSTOMER_HANDOVER_V1423_RELEASE

Date: 2026-10-22; author: Codex under explicit user authorization for continuous scoped local → GitHub → server release. Status: CANDIDATE_GATES_PENDING. Prior local-only stop superseded; production checks remain mandatory.

## UNIQUE_GOAL / CHANGE_SCOPE
Release the existing customer-owner, assignment/handover history, complete paginated formal history and followup continuity candidate. Baseline: remote main 96c2e64efe03e2f17b76beeb463fc4c346def64e (v1.4.22). Frozen application: eb76a46ecdb224edfdbb49aa96f82ba176b2f49c. Existing exact-scope gate selects 42 paths: 35 customer application/evidence paths plus two existing workflows, three existing scope/dependency contract files, one existing isolated component harness and this release record. No unrelated identity-closeout documents or October 16 evidence included. No authentication, WeCom configuration, callback, DataZone, model/retrieval, dependencies, proxy or other application modifications.

## DATABASE_CHANGE
ADD ONLY: nullable Customer.ownerUserId, assignmentVersion default 0, nullable BattleRecord.operatorUserId, CustomerHandover table/indexes and same-enterprise constraints. One migration: 20261022090000_customer_handover. Historical customers remain unassigned; no inferred bulk ownership or historical author/time rewrite. New customer creator is first owner; shared enterprise visibility remains. Verified isolated PostgreSQL migration and business/concurrency tests retained. Production migration NOT RUN yet. Existing release-formal-slot entry must back up and actually restore-test database before migration. Application rollback to v1.4.22 retains additive fields/events; do not drop data. No local fixture/seeding script may run against production.

## LOCAL_VALIDATION
Full installed TypeScript check and npm run build PASS on unchanged runtime and locked dependencies. Prior real database, desktop/390px browser handover and isolation evidence reused. Fresh form logins with separately isolated Chrome sessions validate administrator and 小李, customer/history/handover access and correct role; full email required. Previous credential verification passed, but delivery omitted clear exact login identifiers. Only these two isolated local test identities had their passwords reset through the existing hash function; no credentials recorded here and no authentication-code fix. Existing data remains intact. Release-scope 21 tests and dependency-contract positive/21 negative mutations PASS.

## REVIEW_IMPACT
Changed visible content: existing customer-sandbox/advisor profile adds current owner, management handover and full history controls; action-log retains manual/pasted record entry with clearer optional AI handling; root workbench lists current-owner followups. Four official entries and routing, required normal login and OAuth contracts remain unchanged. Public preflight: /api/health 200 and release header v1.4.22, /login 200, /wecom?target=advisor redirects to original OAuth start, unauthenticated customer-sandbox redirects to login. This is HTTP entry checking, not authenticated WeCom or Tencent review acceptance. Prior v1.4.22 official original-review replay remains unverified. New content still needs original entry checks after deployment; no backend or review reconfiguration permitted.

## RELEASE_STATUS
GitHub candidate CI/Release Gate pending. No image built or deployed in this continuation yet. Server SSH access not available in current session; request for existing connection location pending. Do not infer current container/database/image identity from historical records. Public health only confirms serving v1.4.22. No server backup or migration claimed.

## Related Versions / original records read
- 2026-10-22-customer-handover-local.md: preserve exact delivered business behavior and real isolated evidence; supersede only local stopping condition.
- 2026-10-22-wecom-unified-identity-v1422.md: current production baseline, original entry/identity rules, immutable formal-slot deployment and remaining official review limitations.
- 2026-10-16-reply-fact-fidelity.md: human confirmation and known model limitations stay unchanged; no model calls or prompt repair.
- 2026-10-16-knowledge-relevance-ranking.md and 2026-10-16-v1421-release.md: preserve knowledge ranking and established exact-candidate gate workflow.

UNIQUE_GOAL=scoped customer handover release; DEVIATION_VALUE=0; DEVIATION_STATUS=NONE; GOAL_PROGRESS=local candidate passed, release binding prepared; PROGRESS_DELTA=frozen runtime and fresh login verification; 已完成=local candidate and scope; BLOCKER=GitHub gates pending, server access pending; NEXT_SINGLE_ACTION=run exact candidate GitHub gates.

First candidate 85a4543: all nine CI jobs PASS (39771952024); Release Gate 39771951692 failed because manual-wecom-reply isolated loader lacked overrides for the newly imported customer profile/history children. The test does not render child components; add the two same-style child overrides while preserving all reply/context assertions. No runtime change. Exact successor gates required. Server access recovered from original prior deployment command; live container confirmed v1.4.22 / 96c2e64, healthy. SSH profile selects existing dedicated MarketClaw database and storage. Free disk 2.6 GiB; previous image/archive each approximately 320 MiB and backup below 1 MiB. No cleanup or production write performed. Existing nonbusiness release acceptance enterprise with two members identified for later scoped acceptance.
