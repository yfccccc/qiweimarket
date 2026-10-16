# THREE_CUSTOMER_CASES_CONTEXT — local candidate

- Date/author: 2026-10-16 Asia/Shanghai, Codex. Baseline: 628da6c0ca8df542fd47d483754d1fcc8f7b86dc, existing codex/sales-fact-clarity branch.
- UNIQUE_GOAL: repair missing customer context and irrelevant answers for the three provided business cases, using the existing reply flow. Status: PARTIAL; offline input/retrieval checks pass, new real-model and owner acceptance not performed. No release eligibility.
- Scope: existing manual input, confirmed customer history, fast model request and generic answer instructions. No new reply engine, SCRM, DataZone changes, knowledge writes, Ark calls, network sends, production operations or infrastructure startup.

## Original case pairing and evidence limits

All six local PNGs inspected as 01↔04, 02↔05, 03↔06. Originals extracted under workspace-level docs/acceptance/marketclaw-three-cases-20261016; private screenshots stay outside this repository/commit.

1. AI asks what “6块” means and appends a generic stage question. Actual conversation identifies six urgent manufactured pieces to ship to another address; the employee says they will check. Unpaid status is the user's separately confirmed fact, NOT visible in the screenshot. Do not infer unpaid means production has not started. No historical request capture links this screenshot to a particular commit or proves the model saw the previous conversation.
2. AI repeats the initial dimensions, introduces the company and asks customer identity. Actual conversation says still sourcing, hard to find, then customer specifies small knots after a large-knot question. The screenshot's AI input lacks that later exchange. Both missing supplied context and irrelevant expression contribute; do not demand the model invent sourcing status.
3. AI claims different products use different brands without evidence. Human gives 有行鲨鱼 for edge gluing and 中粘PUR for three-layer pressing. Their purposes differ; neither proves an all-product standard. Local searchable knowledge/evidence files did not contain those exact brands; live effective enterprise knowledge and this historical retrieval result were not obtained. Therefore missing knowledge versus retrieval omission remains UNCONFIRMED.

## Trace and necessary fix

- Current manual API already reads same-customer lastCommunication, three confirmed followups and three prior records. Unassigned identity reads no customer history. No dedicated payment/order system is read in this path; such status is available only if explicitly recorded or supplied.
- analyzeCustomer used history for local signals but omitted it from the fast model contract: confirmed **available data not forwarded**. Add a separate bounded customer_history request field. It remains distinct from approved_facts/citations; no customer record becomes enterprise knowledge.
- Preserve the current question unchanged. Label prior record time, original communication, actual action and next-step plan separately. Instructions prohibit treating a plan as execution or an old state as current; current explicit requirements take precedence. Conflicting/unknown status requires targeted verification.
- Do not seed the model with generic rule drafts when actual customer history exists. Generic instructions prioritize the asked subject, avoid company introductions/identity questions, and preserve process-specific knowledge scope. No fixture values or brands in runtime code.
- Existing numeric evidence check may use supplied history for quantities/specifications; promise, completed-action, negative-fact and citation guards remain. Conservative service-action evidence matching still may reject paraphrases: not relaxed here.
- Existing input placeholder/help explains how to append prior conversation/current verified situation. No added input field, schema, API request contract or persistence. Existing identity, tenant filtering, edit/copy/manual confirmation retained.
- Knowledge retrieval remains tenant-scoped, lifecycle=imported, latest 100 records, existing ranking, max three citations. No evidence justified changing ranking or importing brand facts.

## OFFLINE_VERIFICATION

- scripts/reply-customer-context.test.js: 5/5 pass through actual analyze/retrieval/provider-request and manual-route code with isolated in-memory stores and a no-network provider. Covers unpaid absent/present, full sourcing context/latest requirement, absent/present process-specific knowledge fixture, unassigned isolation and action/plan labels. Supplied glue facts are local test fixtures only, not verified effective knowledge.
- Existing reply-action-facts, reply-knowledge-absence and unassigned-sales-isolation tests: 14/14 pass. New model generation NOT run. The human-authored reference reply is a guard check, not an AI output or business acceptance.
- reply-input-boundary: 3 pass, 1 pre-existing failure. Its line 23 expects a saved negative fact to pass, but prior UNSUPPORTED_ABSENCE guard rejects it. Replayed against HEAD source in memory and reproduced the same failure; no weakening or unrelated test edits.
- Scoped TypeScript noEmit for four runtime files/transitive dependencies: zero diagnostics using existing dependency tree and its React/Next declarations; no installation/build. git diff --check passes. UI change is text-only, not browser acceptance.
- First added route-test run lacked the auth exception class in its test double; preserved the real auth module exports and reran the five new tests successfully. No production fix was needed for that harness error.

## Change and next boundary

- CHANGE_SCOPE: app/api/sales/analyze/route.ts; lib/battle-store.ts; lib/ai/fast-sales-runtime.ts; components/smart-reply-panel.tsx; new focused test; this record and INDEX. DATABASE_CHANGE=NONE. No unrelated refactor or changes to existing untracked trial-extension artifacts.
- Rollback: revert this scoped local commit. No push/merge/tag/deployment authorized or performed. Raw screenshots are local acceptance evidence and are not staged.
- BLOCKER: current effective brand knowledge and historical request/retrieval unavailable; no real-model proof of new natural replies; BLOCKED_OWNER_ACCEPTANCE_MISSING for release. Do not describe interception success as generated-answer quality.
- NEXT_SINGLE_ACTION: read-only verify the current tenant's effective glue knowledge and actual retrieval evidence through authorized existing access; do not import facts or call a model automatically.

## Related Versions / originals consulted

- 2026-10-15-sales-fact-clarity.md: latest source baseline, preserved completed-action/absence guards and prior acceptance limits; avoid repeating broad refinement.
- 2026-10-15-knowledge-office-import.md: preserve existing import/retrieval and human approval; no reimport or knowledge architecture work.
- 2026-10-15-v1419-release.md: preserve authorization and release boundaries; no deployment scope.
- 2026-10-13-manual-wecom-reply.md: reuse existing manual entry, identity/race guards and three-level controls.
- 2026-10-12-reply-page-fallback-fix.md: preserve explicit provider failure without rule fallback and existing complete-FAQ retrieval.

DEVIATION_VALUE=0; DEVIATION_STATUS=无偏离. GOAL_PROGRESS=local context fix verified; PROGRESS_DELTA=history reaches model instead of being dropped. 已完成=paired screenshot review, minimal candidate, bounded offline verification. Stop here; do not claim production or real-model acceptance.
