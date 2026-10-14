# MarketClaw v1.4.17 runtime knowledge revision candidate

- Date: 2026-10-14 Asia/Shanghai. Author: Codex. Status: LOCAL_VERIFIED_NOT_DEPLOYED.
- Baseline: v1.4.16 / 0dc88fdfaf9acccd97ccefa47418a51d2fbc5fa7; owner confirms phone manual reply accepted.
- Objective: reuse the knowledge-single-entry candidate's runtime revision propagation; do not change the Tencent pending program or enable real-chat access.

## CHANGE_SCOPE

- lib/sales/current-conversation-reply.ts, lib/wecom/datazone-client.ts, lib/wecom/datazone-knowledge.ts: exact reuse from 6a3b310. Effective enterprise knowledge snapshot, existing lazy knowledge-copy handshake, start/result revision, revision-scoped job/cache and revalidation before returning results. No new synchronization mechanism.
- scripts/current-conversation-p0.test.js and scripts/datazone-protocol.test.js: reuse the existing candidate assertions and knowledge-boundary double required by the changed runtime.
- scripts/datazone-runtime-revision.test.js: direct execution of actual TypeScript services against isolated provider/storage doubles. Checks different enterprise revisions, start/result parameters and job identity, customer/tenant isolation, no duplicate start, denied permission, old-program rejection, disabled knowledge and concurrent revision changes.
- Existing release scope/workflow version selectors: bind this candidate to v1.4.17 using the unchanged exact-scope mechanism. No gate relaxed, new workflow or deployment tool.
- This release record and index only. Runtime files outside the three above remain identical to v1.4.16, including manual reply components, Ark path, API routes and authentication.
- DATABASE_CHANGE=NONE. No schema, migration, permission, production configuration, Tencent artifact, SDK program, prompt, credential or shared-server change. No incidental refactoring.

## Validation and limits

- Existing 30 Node protocol/current-conversation/manual-component checks passed on the knowledge worktree. TypeScript noEmit passed.
- Existing knowledge lifecycle acceptance passed using bundled Python with PYTHONUTF8=1: first import, update, disable, upload failure, concurrent edit and cross-tenant denial. Initial environment failures were missing Python PATH and Windows text encoding; business code unchanged.
- New runtime revision test passed with real service/effectiveKnowledge code and isolated storage/provider transport. Not an official Tencent ingestion/model/chat test.
- Manual frontend and analysis route are preserved from the accepted v1.4.16 baseline; no new phone acceptance is inferred from component tests. Post-deployment phone regression remains required.
- Old program cannot complete the required knowledge handshake, so no prepare/start/result follows its failure. The original permission check precedes knowledge synchronization. No fallback uses a static kb_id/revision or fabricates results.
- Tencent new version is under review and start/result saved per owner report; no browser retry, review mutation, deployment or new-message access in this task.
- GitHub CLI read returned HTTP403 rate limit; Git HTTPS read returned SEC_E_NO_CREDENTIALS. Connected GitHub read works. No credentials changed. CI/build/release approval/production deployment pending.
- Rollback target for eventual release is the unchanged v1.4.16 fixed artifact; actual backup, image identity and deployment context must be rechecked by the existing release process before any switch.
- PRODUCTION_DEPLOY_PERMISSION=NONE until owner approves the final version/commit. Real automatic chat acceptance remains separate after Tencent approval, deployed program identity, four capabilities and scoped authorization are verified.

## Related Versions consulted

- 2026-10-13-manual-wecom-reply.md: accepted v1.4.16 fixed baseline and existing deployment route; retain manual behavior and rollback.
- 2026-10-12-datazone-single-knowledge-entry.md: reuse 6a3b310 runtime implementation, no second enterprise maintenance entry.
- 2026-10-12-datazone-knowledge-gate-fix.md: preserve exact version scope and frozen runtime checks; no gate redesign.
- 2026-10-12-datazone-authorized-activation.md: distinguish old running program from review candidate and real chat authorization.
