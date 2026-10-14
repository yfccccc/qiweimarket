# MarketClaw v1.4.17 runtime knowledge revision candidate

- Date: 2026-10-14 Asia/Shanghai. Author: Codex. Status: LOCAL_VERIFIED_NOT_DEPLOYED.
- Baseline: v1.4.16 / 0dc88fdfaf9acccd97ccefa47418a51d2fbc5fa7; owner confirms phone manual reply accepted.
- Objective: reuse the knowledge-single-entry candidate's runtime revision propagation; do not change the Tencent pending program or enable real-chat access.

## CHANGE_SCOPE

- lib/wecom/datazone-client.ts and lib/wecom/datazone-knowledge.ts: exact reuse from 6a3b310. Effective enterprise snapshot and existing lazy knowledge-copy handshake. No new synchronization mechanism.
- lib/sales/current-conversation-reply.ts: reuse the candidate plus one reproduced task-binding correction. Keep existing stable conversation/message identity, bind knowledge_revision inside existing analysisJson, compare the original task version before result calls or cached replies, and recheck before storing/returning results. A mismatched pending task becomes failed; the same message is not recreated, while a new message can proceed. No database migration.
- scripts/current-conversation-p0.test.js and scripts/datazone-protocol.test.js: reuse/update only the corresponding knowledge-boundary assertions and isolated task fixtures.
- scripts/datazone-runtime-revision.test.js: direct execution of actual TypeScript services against isolated provider/storage doubles. Checks different enterprise revisions, start/result parameters and job identity, customer/tenant isolation, no duplicate start, denied permission, old-program rejection, disabled knowledge and concurrent revision changes.
- Existing release scope/workflow version selectors: bind this candidate to v1.4.17 using the unchanged exact-scope mechanism. No gate relaxed, new workflow or deployment tool.
- Reuse the prior a962919 CI fixes required by observed failures: full history only for the historical-source typecheck job, and disable optional Gitleaks artifact upload (scan/failure/job summary retained). Previous run explicitly reports no leaks and artifact quota exhaustion. No scanner exclusion, credentials, infrastructure or quota cleanup.
- This release record and index only. Runtime files outside the three above remain identical to v1.4.16, including manual reply components, Ark path, API routes and authentication.
- DATABASE_CHANGE=NONE. No schema, migration, permission, production configuration, Tencent artifact, SDK program, prompt, credential or shared-server change. No incidental refactoring.

## Validation and limits

- Existing 30 Node protocol/current-conversation/manual-component checks passed on the knowledge worktree. TypeScript noEmit passed.
- Existing knowledge lifecycle acceptance passed using bundled Python with PYTHONUTF8=1: first import, update, disable, upload failure, concurrent edit and cross-tenant denial. Initial environment failures were missing Python PATH and Windows text encoding; business code unchanged.
- New runtime revision test passed with real service/effectiveKnowledge code and isolated storage/provider transport. Not an official Tencent ingestion/model/chat test.
- Reproduced on the original candidate: changed knowledge plus retained notification created another task for the same message. Fixed using existing task metadata/status; 23 affected checks passed, and the final new-message recovery scenario passed. Eight manual component tests passed against unchanged v1.4.16 source. No new UI behavior.
- Manual frontend and analysis route are preserved from the accepted v1.4.16 baseline; no new phone acceptance is inferred from component tests. Post-deployment phone regression remains required.
- Old program cannot complete the required knowledge handshake, so no prepare/start/result follows its failure. The original permission check precedes knowledge synchronization. No fallback uses a static kb_id/revision or fabricates results.
- Tencent new version is under review and start/result saved per owner report; no browser retry, review mutation, deployment or new-message access in this task.
- Draft PR79 created through the existing GitHub connector; no credential change. Git fetch works under granted sandbox escalation. CI runs started; final candidate checks, build/release approval and production deployment remain pending.
- Read-only existing SSH path confirms production v1.4.16 / 0dc88fdfaf9acccd97ccefa47418a51d2fbc5fa7, fixed image 7e00ed80f859a2e93385ec8737d8dc28e8dc1be5c4fb1cbb7e3913e556790071, healthy. Effective knowledge is enabled; DataZone tenant configuration is absent (count zero). No automatic access is enabled by deploying code alone, and no production configuration was changed.
- Rollback target for eventual release is the unchanged v1.4.16 fixed artifact; actual backup, image identity and deployment context must be rechecked by the existing release process before any switch.
- PRODUCTION_DEPLOY_PERMISSION=NONE until owner approves the final version/commit. Real automatic chat acceptance remains separate after Tencent approval, deployed program identity, four capabilities and scoped authorization are verified.

## Related Versions consulted

- 2026-10-13-manual-wecom-reply.md: accepted v1.4.16 fixed baseline and existing deployment route; retain manual behavior and rollback.
- 2026-10-12-datazone-single-knowledge-entry.md: reuse 6a3b310 runtime implementation, no second enterprise maintenance entry.
- 2026-10-12-datazone-knowledge-gate-fix.md: preserve exact version scope and frozen runtime checks; no gate redesign.
- 2026-10-12-datazone-authorized-activation.md: distinguish old running program from review candidate and real chat authorization.
