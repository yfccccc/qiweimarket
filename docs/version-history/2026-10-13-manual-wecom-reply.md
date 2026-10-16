# MANUAL_WECOM_REPLY_CANDIDATE

- Date: 2026-10-13 Asia/Shanghai. Author: Codex. Baseline: local a962919fae8251909363ebafa55702471960f929 on codex/knowledge-single-entry, incorporating frozen knowledge candidate 6a3b310. Production release baseline v1.4.15 is unchanged; no new release version/tag.
- Objective: automatic current-conversation reply remains default; explicit user input is always available in the same reply panel and takes priority for this question. Never convert DataZone content to an external plaintext input.
- Status: LOCAL_CANDIDATE_REAL_ARK_API_COMPONENT_PASS_PHONE_PENDING. OWNER_ACCEPTANCE=BLOCKED_OWNER_ACCEPTANCE_MISSING. No push, merge, official build or production deployment performed.

## Root cause and actual route

- /wecom-sidebar/reply -> WecomSalesPage -> WecomSalesWorkspace -> SmartReplyPanel. The panel rendered its input only for mode=manual; workspace selected that mode only without externalUserId. loadManualReply independently returned early for externalUserId. Both suppressed the existing manual flow for a verified WeCom customer.
- Existing /api/sales/analyze has no notification/DataZone prerequisite. It validates application identity, resolves customer with enterpriseId, retrieves tenant knowledge and invokes existing analyzeCustomer/Ark. Failure remains HTTP503 AI_UNAVAILABLE rather than a fabricated rules recommendation. No service replacement needed.

## CHANGE_SCOPE

- components/smart-reply-panel.tsx: existing input and generate button always available; neutral active-input label and concise automatic-notification notice. Existing three-level reply editing/copy controls reused. No mode selection page or knowledge input.
- components/wecom-sales-workspace.tsx: allow explicit text for matched WeCom customers through existing manual endpoint, recheck current native identity before submission; guard automatic responses/errors and obsolete manual responses against user edits/customer changes. Panel key follows customer instead of generated result to avoid remounting the input during generation. Context changes clear both inputs/results. Explicit text is not populated from DataZone output; no added sessionStorage persistence for WeCom text.
- scripts/manual-wecom-reply.test.js: eight isolated actual-component/hook/transport tests covering availability, submission, editing/copy callback, races, switching, failure and default automatic flow. Transport doubles are explicitly labeled, not AI acceptance.
- scripts/current-conversation-p0.test.js: update mandatory input test prop and obsolete no-manual-input assertion to new authorized behavior; automatic isolation/send boundaries retained.
- docs/acceptance/2026-10-13-manual-reply-real-ark.cjs + .json: single real Ark API/component verification with clear isolation boundary; this record and INDEX entry.
- DATABASE_CHANGE=NONE. API/server authorization, prompts, retrieval, DataZone program/config, OAuth, permissions, deployment workflow and production untouched. Existing unrelated workspace changes retained. No incidental refactor.

## Validation

- node --test scripts/manual-wecom-reply.test.js scripts/current-conversation-p0.test.js: 25/25 pass. TypeScript --noEmit --incremental false: pass. Targeted diff whitespace check: pass.
- One bounded read-only SSH observation confirmed current app image prefix 01c7f8b59767 (consistent with retained v1.4.15 record); then only authorized imported enterprise knowledge and existing Ark configuration read into process memory. No customer/history read. No key printed or saved. No production database write or usage ledger write.
- Real original POST handler, request validation, retrieval, analyzeCustomer, Ark and reply validation executed locally. Database and authenticated identity are isolated fixtures; knowledge is the current 30 imported source records from the authorized enterprise. Usage recorded only in memory/evidence. Test question: 精配料是什么？ HTTP200 STANDARD; three distinct outputs and full FAQ024 citation. Ark success, knowledgeUsed=true, 2126 tokens.
- Replies correctly distinguish half width/thickness versus full length/width/thickness, explain processing allowance and avoid treating these as material quality levels. Response and exact source excerpt retained in evidence JSON.
- Same generated response was applied to actual candidate component callbacks: edit text then copy callback returned exact edited string. Clipboard is a test double; not an OS/mobile clipboard claim. Actual phone/browser flow not run. Restricted browser control was not retried or bypassed.
- No local HTTP server, database, Docker/WSL or build created. Verification processes exited; secret only in their memory. Source snippets/citations in evidence are authorized enterprise knowledge, not chats.

## Remaining and release boundary

- Phone full flow = PENDING (candidate not exposed to phone). Do not claim clipboard/browser/user acceptance from hook tests. Existing staging access is needed before giving one short owner phone acceptance sequence; do not use production as an unapproved staging substitute.
- Real automatic chat = NOT_PASSED. Last verified new DataZone candidate is under review but start/result declaration examples omit knowledge_revision; correction remains pending, withdrawal impact unconfirmed. No review mutation this turn.
- The local branch includes earlier unpublished knowledge/gate changes; this two-component delta is not authorization to ship the entire branch. Before any release, identify exact cumulative scope/commit, complete real entry-point/owner acceptance and obtain explicit release approval. No merge/tag/push now. Retain stable v1.4.15 and rollback assets.
- Rollback for this unshipped candidate is scoped local reversal of these two component changes; no production rollback needed. DEVIATION_STATUS=NONE.

## Related Versions / original records consulted

- Latest DATAZONE_KNOWLEDGE_GATE_FIX (2026-10-12): retain frozen artifact and pending cloud gate state, no gate changes here.
- Latest DATAZONE_SINGLE_KNOWLEDGE_ENTRY (2026-10-12): retain lazy synchronization and fail-closed stale knowledge boundary; no changes to program/runtime knowledge copy.
- Latest DATAZONE_AUTHORIZED_ACTIVATION (2026-10-12): distinguish original online adapter from real chat/permissions/model acceptance.
- MARKETCLAW_V1415_GENERIC_REPLY_RELEASE (2026-10-12): reuse verified Ark/retrieval runtime and safe three-level response, current stable rollback chain.
- REPLY_PAGE_FALLBACK_FIX (2026-10-12): preserve true provider failure, real API path and evidence standards; its historical browser pass does not count as current phone acceptance.

## Isolated release application

Proposed version v1.4.16, based directly on stable b166bf4428b93c7ecc978d1554c2f8c3910e4696. Only this manual-input delta and its tests/evidence are included; knowledge bridge and gate changes remain on their original branch. No official tag or deployment. Real Ark evidence above predates isolation; runtime service/retrieval/provider unchanged. Candidate-specific component tests and TypeScript must pass before requesting release. Phone acceptance remains blocked on a verified accessible candidate; owner approval is required to defer it until after production release.

## Candidate verification and release request (2026-10-13)

- Candidate tree overlay over stable baseline passed the 25 related tests and TypeScript with zero errors. No full checkout, server or build was created. Overlay excludes all unpublished knowledge/gate changes and unrelated dirty files. Real Ark API/retrieval/provider files have no difference between baseline and the earlier tested HEAD; prior real Ark result is reused, not reclassified as phone acceptance.
- Read-only current host observation: existing MarketClaw edges bind 127.0.0.1:3251-3254 only; active app origin is https://market.zhengmu.cn. No verified independent candidate origin or existing WeCom phone staging login found. No browser retry, login change or new environment. These facts do not prove phone access to a candidate.
- CHANGE_SCOPE: two components, two associated tests, real Ark runner/evidence and history/index (8 files). DATABASE_CHANGE=NONE. No API, permissions, customer data, secret/config, OAuth, DataZone, build/release workflow changes. No unrelated refactoring.
- Requested release sequence: authorize this candidate for existing GitHub PR/CI and scoped release gates; if successful use one official artifact, predeploy backup and recovery checks, retain stable v1.4.15 image/environment/database restoration, deploy and health-check. No current permission to push or deploy inferred.
- Explicit owner exception required: postpone real WeCom phone acceptance until after authorized release, because no usable candidate phone environment is verified. This conflicts with the normal pre-release owner acceptance gate and is NOT waived here. BLOCKED_OWNER_ACCEPTANCE_MISSING.
- Post-release acceptance, only after version verified: existing WeCom customer toolbar smart reply; paste 精配料是什么？ and edit once, generate, edit one reply, copy and paste into chat composer without sending. Verify actual input, knowledge, edited text and OS clipboard. Failure: stop rollout and restore v1.4.15 through existing rollback path; do not patch production. Auto chat and DataZone protocol correction remain independently pending.
