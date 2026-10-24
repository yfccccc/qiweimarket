# Yunmubao manual smart-reply incident — 2026-10-24

## Objective and scope

Restore ChengDaoAo's manual reply for “请问你们主要做什么产品？” through the original WeCom entry. Preserve customer/history access already accepted in the preceding AgentID maintenance. No forced customer creation, DataZone dependency, automatic message, followup write, tenant/role change or substituted company knowledge. Real phone generation, three lengths, editing and copying are required before closure.

Status: LOCAL_CANDIDATE_VERIFIED / NOT_DEPLOYED. Production remains v1.4.23, commit `686d8a460a718087cdd92ffa78bf152c1742cb81`, image `sha256:a641f9abdc2007434c8ccf4aa68c3c50009f6330882bb1d68b72c7a952297777`. PR #87 is not deployed. No production configuration, database, model subscription or application change has been made for this incident. The owner subsequently approved the exact same-family 260428 migration and necessary validation; approval does not waive capacity gates.

## Actual evidence

- At 2026-10-24 13:47:11 +08, the existing app was healthy and its version/image matched the above baseline. Recent app logs contained OAuth events but no useful analyze failure cause; the inspected Caddy window contained no structured request trace. The historical phone request HTTP status, error response, DOM `data-error-code` and client timing were **not captured**. Do not report inferred values as observed HTTP evidence.
- The exact enabled ChengDaoAo binding and enterprise were verified. Three `smart_reply` usage records for that member at 05:39:56.584Z, 05:40:21.262Z and 05:41:36.175Z reported `unavailable`, latencies 235/82/83 ms, original Ark model `doubao-seed-2-0-lite-260215`, zero knowledge used and no token counts. These establish backend provider attempts, not a browser response capture.
- One bounded upstream diagnostic at 05:49:34.467Z used the original production structured schema/system contract, original configured Ark model/credential and the owner's exact question, with no customer history or other-enterprise knowledge. Result: **HTTP 400, `InvalidEndpoint.ClosedEndpoint`, 171 ms, no generated output**. This is an upstream diagnostic, not the original phone packet replay. No raw provider message, credential or response content was retained.
- Authorized console lookup after owner login: account `zhengmu` / ID `2129711181`, Beijing; original preset endpoint `ep-m-20260818000239-64hk7`, model `doubao-seed-2-0-lite-260215`, status **已停止**, creation 2026-08-18 00:02. Model family remains subscribed, free balance 0 / 500,000 tokens. Purchase mode is existing token-based postpayment. Available account balance observed ¥102.73, pending payments 0; model usage-limit switch false. These observations do not support an assertion of unpaid billing or missing subscription.
- Official [model deprecation notice](https://docs.volcengine.com/docs/ark/model-deprecation-notice?lang=zh), read in the browser, explicitly sets this exact model's EOS to **2026-10-22 14:00 UTC+8**. This agrees with the stopped endpoint and upstream error. The current table recommends `doubao-seed-2-1-lite-260915`; its automatic replacement column identifies `doubao-seed-2-0-lite-260428`. Do not confuse those columns or treat the stale console label “即将下线” as proof that the old version is still available.
- Official [error-code reference](https://docs.volcengine.com/docs/ark/error-codes?lang=en) defines `InvalidEndpoint.ClosedEndpoint` as a closed or temporarily unavailable endpoint. The deprecation notice plus actual endpoint state establishes the present cause; free-quota exhaustion alone was not used to infer it.
- Exact enterprise's enabled default business pack exists. `KnowledgeSource` returned no rows. At 06:02:20.979Z, tenant-filtered groupings of `ArsenalItem` and `ReplyPhrase` also returned no rows. This business-pack content absence is separate from the upstream failure: after restoration the reply must acknowledge insufficient product information, not invent it or use another company's assets.

Evidence image: [Official EOS notice](../acceptance/2026-10-24-ark-model-eos.jpg). The image contains public documentation only.

## Existing chain review

`/api/sales/analyze` permits `customerId=null`; it invokes the existing Ark provider under the authenticated enterprise/member usage context. The provider maps upstream non-success 400 to unavailable; the route maps provider failure to `AI_UNAVAILABLE`. This explains the generic UI but is code-path evidence, not a captured phone HTTP 503 or red-box attribute. There is no evidence that the observed 82–235 ms provider failures arose from the 35-second browser timeout, result schema rejection or frontend session binding check.

The UI validates analysis-session/question bindings and uses the same result for short/standard/detailed replies. Those guards, manual editing, copying and customer-switch isolation must remain intact. Generation must not save a formal followup or send a customer message.

## Scoped candidate — owner approved

The old version cannot be restarted after provider EOS. The least version change for review is **same Ark, same Doubao-Seed-2.0-lite family, `260215` → `260428`**, as identified in the official automatic-replacement column. After reviewing the exact target, shared-application impact and unchanged price, the owner explicitly replied: “批准同系列 260428 最小迁移及必要验证”. Migration is authorized but has not been applied to production.

- Production setting: `MARKETCLAW_LLM_MODEL`; keep provider, Beijing base URL, key, schema, timeout and authorization unchanged. This environment setting is application-wide: all MarketClaw enterprises using this provider are affected, not only Yunmubao. No unrelated Ark subscription is touched.
- Console price for the proposed version equals the old listed price: ≤32k input, ¥0.6 per million uncached input tokens and ¥3.6 per million output tokens; upper listed tiers ¥1.8/¥10.8. No fixed purchase or recharge is proposed; actual use consumes the existing balance. Example only: 5,000 uncached input + 900 output tokens at the lowest tier costs ¥0.00624 per request. This is not measured usage or a promised monthly bill.
- First verify the actual existing schema and fact guards against this same enterprise's original question with null and linked isolated-test customer contexts. Verify three lengths, edit/copy and isolation, without a fake reply or cross-enterprise knowledge.
- Fix/pin a repository-traceable candidate and use the existing controlled configuration/release process after approval. Changing a live process environment generally requires an application restart/recreation; exact deployment path and gates must be checked before any production write. No hot source edit, unversioned replacement image or capacity waiver.
- Capacity remains a separate known release constraint. Do not promise that a model-version approval removes capacity/security gates. Huawei expansion and further deletion stay paused.
- Retain exact prior configuration for reversal, but restoring the retired model would restore the broken AI state; it is configuration reversibility, **not a working AI rollback**. Customer/history remains usable. Do not label rollback-ready without a validated recovery path.

## Verification status

| Item | Result |
| --- | --- |
| Original customer/history access, workbench and toolbar | PASS — owner's prior actual acceptance retained |
| Exact employee provider usage and bounded upstream failure | PASS — failure reproduced and classified |
| Original Ark account/endpoint/EOS identification | PASS — console + official notice |
| Original phone HTTP and `data-error-code` capture | NOT CAPTURED |
| Model restoration/migration | Owner approved; local candidate passes; production NOT EXECUTED |
| Real phone original-question generation | NOT PASSED |
| Null and linked local-fixture generation, 3 lengths | PASS — two real 260428 calls after prompt repair; no production writes |
| Edit/copy/customer-switch UI contracts | PASS — existing offline component tests; real phone NOT VERIFIED |
| Typecheck/build/CI | Full local typecheck and build PASS; GitHub candidate checks tracked below |
| Production DB/config write, app deployment, new fee/subscription | NONE |
| Tencent review / DataZone | NOT VERIFIED |

## Approved candidate implementation and actual checks

On 2026-10-24 the owner approved the exact 260428 migration and its usage-based fees. A production read-only check at **14:18:05 +08** confirmed `ecs-197424`, unchanged healthy image and `npm run start`. Its actual `scripts/start.js:22` rejects any model other than 260215. Therefore changing only the environment would fail startup; hot-changing the environment or overriding the startup command is not a valid repair.

CHANGE_SCOPE:
- `scripts/start.js`, `scripts/preflight.js`, `lib/ai/reasoning-v3-runtime.ts`: pin the approved 260428 version instead of retired 260215; retain exact-provider, authentication and validated-runtime guards.
- `.env.example`, `deployment/shared-host/.env.example`, `.github/workflows/v1-release-gate.yml`: align sample configuration and existing gate runtime with the same approved version; no real secret/env file changed. Add the production-startup rejection test to the existing gate.
- `lib/ai/fast-sales-runtime.ts`, `scripts/reply-knowledge-absence.test.js`: when asked about company offerings with no facts/materials, omit speculative rule drafts and explicitly require uncertainty rather than invented products or ongoing/completed actions. Known company evidence remains unchanged.
- `lib/ai/pricing.ts`, `scripts/ai-operations-acceptance.js`: add verified 260428 prices without deleting or editing the historical 260215 snapshot. Console tiers read individually: ≤32k 0.6/3.6, 32k–128k 0.9/5.4, 128k–256k 1.8/10.8 CNY per million input/output tokens. Existing estimate semantics remain; provider billing is authoritative.
- `scripts/fast-sales-live-acceptance.js`, `scripts/reasoning-v3-contract-acceptance.js`, `scripts/ark-model-version.test.js`: align live/version contracts and verify old/unapproved models and test/disabled authentication cannot start production.
- `scripts/yunmubao-model-migration-acceptance.cjs`: bounded, explicit-opt-in real-call validation with readonly target/empty-knowledge checks, in-memory original credential, local readonly customer fixture and no production database writes. This is not phone/login acceptance.
- This record, index, public EOS screenshot and sanitized model receipt. No incidental refactoring. No permissions/API schema/tenant/customer-data change. DATABASE_CHANGE=NONE.

Real model evidence is in [migration receipt](../acceptance/2026-10-24-yunmubao-model-migration.json). The first two calls returned structurally valid output in 8025/7127 ms but human review found unsupported “正在核对” wording; their original receipts remain in `previousRuns`. Structural PASS there is not content acceptance. After the minimal prompt correction, the exact question returned three levels in **5570/5015 ms**, explicitly stating insufficient product information for null and linked-local-fixture contexts. Actual tokens: 2238+196 and 2238+201. No fixed answer was substituted. All four new-version calls cost approximately **¥0.0089472** at the verified text tier; this is a calculated estimate, not an observed invoice. The earlier retired-model probe generated no tokens. The constraint only applies without confirmed customer history, so it does not override evidence that a recorded action actually happened. This additional condition does not alter either verified empty-history request.

Local checks executed with the installed Node/TypeScript, without downloading tools:
- `node node_modules/typescript/bin/tsc --noEmit`: PASS.
- `npm run build`: PASS (Next 16.4.2 inherited from PR #87; no new dependency upgrade in this candidate).
- `node --test scripts/reply-knowledge-absence.test.js scripts/reply-fact-fidelity.test.js scripts/manual-wecom-reply.test.js scripts/unassigned-sales-isolation.test.js scripts/reply-customer-context.test.js scripts/reply-action-facts.test.js`: **36/36 PASS**. Component edit/copy tests use transport doubles and are not real WeCom acceptance.
- `node --test scripts/ark-model-version.test.js`: **2/2 PASS**.
- `node scripts/ai-operations-acceptance.js`, `node scripts/reasoning-v3-contract-acceptance.js`, `node scripts/production-llm-provider-contract-acceptance.js`, `node scripts/fast-sales-mode-acceptance.js`: PASS. Offline contracts are not reported as model calls.
- `npm audit --omit=dev --audit-level=high`: **0 vulnerabilities**.

Capacity observation: `df -Pk /` total 123727160 KiB, used 105318916 KiB, available **13254136 KiB = 12.640 GiB**, usage **89%**. It fails both unchanged requirements (≥35 GiB available AND ≤70% usage). Available-space gap alone is **22.360 GiB**, not a disk purchase specification. No image transfer, app restart/recreation, backup-for-deploy, migration or deployment was attempted. Do not use this incident as an implicit capacity waiver; Huawei and additional cleanup remain paused. Production v1.4.23 continues to use the retired model, so the original phone smart-reply incident is **not resolved online**.

## GitHub candidate and exact scope registration

[Draft PR #89](https://github.com/yinuocheng123-cloud/qiweimarket/pull/89) is stacked on #88, with frozen application commit `d3cbf313fdd8d3dc99ec6e08e62851300c72e90c`. No official merge/tag/release exists for this candidate. Its inherited PR #87 changes remain distinct and undeployed.

Initial [CI 40070905630](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/40070905630) passed build, typecheck, lint, security, Prisma, database isolation, Fast Sales and Deep contracts, but **failed shared-host exact scope**: workflows still selected the immutable v1.4.24 profile for the previous #87 candidate. This was a real failure, not ignored. The existing mechanism now adds a separate **v1.4.25 candidate profile**, based on #88's fixed `4b565e4`, with exactly 22 named files and frozen application `d3cbf31`. v1.4.24 and older profiles remain unchanged. New profile tests reject missing/extra paths, unrelated auth/database/WeCom changes and any subsequent runtime drift; **23/23 scope tests PASS**. Both existing workflows select that new candidate profile. This version identifier is for candidate checks; it is not an issued release or permission to bypass staging/capacity gates.

The scope registration adds only `scripts/wecom-p0-release-scope.js`, its test and the existing CI workflow selector to the CHANGE_SCOPE above. No check was removed or relaxed. Network EOF/TLS errors prevented the initial Release Gate dispatch; no Release Gate success was inferred. The existing workflows are rerun against the corrected committed scope.

## Related Versions and retrieved context

- `2026-10-24-yunmubao-agentid-maintenance.md`: actual one-field maintenance and owner-confirmed customer/history access; prevents relitigating the resolved access incident or changing identity/permissions.
- `2026-10-23-wecom-entry-recovery-v1424.md`: unreleased PR #87 scope and capacity/security constraints; do not represent it as deployed.
- `2026-10-22-customer-handover-v1423-release.md`: actual production baseline and retained customer/author/handover behavior.
- `2026-10-16-reply-fact-fidelity.md`: no fabricated facts or fixed success fallback; human review remains required.
- `2026-10-16-knowledge-relevance-ranking.md`: enterprise-scoped knowledge and source selection; no use of Yuanpei material for Yunmubao.
- Read project AGENTS, rebuild charter and LOG_OPERATIONS_SOP; retain redaction, provider-unavailable stopping rule, current gates and maintenance boundaries.

UNIQUE_GOAL=restore the actual manual smart-reply flow. DEVIATION_VALUE=0; DEVIATION_STATUS=NONE. GOAL_PROGRESS=local model/contract candidate verified, production not restored. PROGRESS_DELTA=approved same-family migration, real generation and bounded prompt repair verified. 已完成=diagnosis, scoped candidate and local validation. BLOCKER=production capacity gate fails; live phone generation/edit/copy acceptance pending. NEXT_SINGLE_ACTION=complete candidate GitHub checks, then retain it until the capacity constraint is resolved within separately authorized scope.

Final input scoping additionally excludes product complaints from the offering prompt. The original verified question and empty-history model requests are unchanged, so no additional paid replay was needed. The 7-test knowledge-absence suite passed including this complaint case. Final application freeze is d3cbf313fdd8d3dc99ec6e08e62851300c72e90c; subsequent scope/document commits do not change runtime.

The corrected-scope CI 40073247204 and Release Gate 40073256648 then reached the security contract and failed because its version selector did not yet recognize v1.4.25, incorrectly expecting Next 16.3.8. The caller audit found that exact remaining selector. scripts/security-patch-contract.test.js now recognizes the fixed candidate baseline and requires the entire manifest and lockfile to equal the already reviewed baseline, plus the original Next 16.4.2 lock hash. All 21 negative mutations and the native PNG/AVIF roundtrip pass locally; no dependency file changed. The exact scope is now 22 files including that necessary gate caller. Runtime remains d3cbf31. This is not a skipped audit or permitted dependency drift.

- Third gate run (`40074599665`, Release Gate `40074612309`, commit `7841e2f`) passed scope and security checks but stopped at the package provenance fail-closed test: the model change in the deployment environment example required its sealed hash to be regenerated. Used the existing `runtime-dependency-lock.js bootstrap` generator; verified the only lock change is the SHA-256 for `.env.example`. Dependency count remains 444, unknown dependencies 0. No gate was disabled. The exact candidate scope is 23 files. Production remains unchanged; this lock synchronization does not alter application runtime.

## Final candidate checkpoint

- Verified candidate: `49a3c73a4137edffb63dd6dd93e8c3e13b9ad75e`; frozen application code remains `d3cbf313fdd8d3dc99ec6e08e62851300c72e90c`. Final exact scope: **23 files**.
- [CI 40076896283](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/40076896283): **SUCCESS**, all 9 jobs, including build, typecheck, security, database tenant isolation and shared-host release chain.
- [Release Gate 40077244409](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/40077244409): **SUCCESS**, including isolated migrations, identity/tenant tests, production dependency audit, build, disposable CI image and Compose integration. These are isolated GitHub checks, not production migration, published image or real WeCom acceptance. Its dispatch response timed out locally; the result was confirmed afterward through the GitHub connector, not inferred.
- This final checkpoint is a documentation-only follow-up to the tested SHA. It changes no runtime, dependency, deployment template or gate. The two successful runs certify the exact SHA above; no checks are claimed for an untested later documentation commit.
- Production deployment: **NOT EXECUTED**. Production remains v1.4.23 / `686d8a460a718087cdd92ffa78bf152c1742cb81`, still configured for retired 260215. No new release tag, production image transfer, live source edit, production environment mutation or app restart. PR #89 remains Draft and stacked on the existing maintenance branch; no official branch merge.
- Active blocker: real server capacity fails both unchanged thresholds (last observed 12.640 GiB available / 89% used; required >=35 GiB / <=70%). Huawei expansion and further cleanup remain paused by the owner. Do not bypass this with a live startup override or environment-only change.
- Owner acceptance: **BLOCKED_OWNER_ACCEPTANCE_MISSING** for the new smart-reply flow. Same-phone generation, length switching, editing, copying and real customer switching remain **NOT VERIFIED**, and cannot be completed against an unchanged broken production model. Previously accepted customer/history access remains PASS.
- UNIQUE_GOAL: restore the original Yunmubao manual smart reply. DEVIATION_VALUE=0; DEVIATION_STATUS=NONE. GOAL_PROGRESS: approved replacement proven through real bounded model calls and all candidate technical gates, not restored online. PROGRESS_DELTA: CI and Release Gate blockers resolved. 已完成: diagnosis, same-family candidate, source-grounding correction and GitHub evidence. BLOCKER: production capacity; subsequent real phone acceptance pending. NEXT_SINGLE_ACTION: after the paused capacity work is authorized and both real thresholds pass, resume the existing versioned release and original-phone acceptance; no new feature work.

## 2026-10-24 release configuration preparation follow-up

UNIQUE_GOAL: complete the existing 260428 candidate's image/runtime configuration pairing; no product expansion or production mutation. Reused the three recent original records and the release standard. This supersedes the earlier wording that owner phone acceptance is the present deployment blocker: **PRIMARY_BLOCKER=PRODUCTION_CAPACITY_NOT_COMPLIANT**. Phone generation, length switching, editing, copying and customer switching are **POST_DEPLOYMENT_ACCEPTANCE_PENDING**; no repeated phone action or model migration approval is requested now.

Read-only current configuration evidence (hostname `ecs-197424`, no credentials/config contents emitted):

| Slot | Compose root | Controlled interpolation source | Actual resolved app runtime source | Resolved model |
| --- | --- | --- | --- | --- |
| Formal | `/opt/marketclaw/release-artifacts/v145-7dd942a/deployment` | `/opt/marketclaw/release-runner/current-active.env` | `/opt/marketclaw/release-artifacts/v146-58db28a/deployment/.runtime.env` | `doubao-seed-2-0-lite-260215` |
| Candidate | `/opt/marketclaw/release-artifacts/v146-58db28a/deployment` | `/opt/marketclaw/release-runner/current-candidate.env` | same original `.runtime.env` | `doubao-seed-2-0-lite-260215` |

Both resolved to the existing v1.4.23 image ID; neither Compose file had an explicit model environment override. The existing runner only changed image/release interpolation fields and therefore **did not cover the model migration**. Changing `.env.example` alone would leave both containers with the retired model. No server file was changed during this inspection.

CHANGE_SCOPE for this follow-up:
- `scripts/start.js` and startup tests: the verified image can report its fixed model contract or run its original production guards without spawning Next. Normal startup retains those same checks; no auth/provider bypass.
- `scripts/prepare-release-model.cjs`, `scripts/release-production.ps1`, `deployment/shared-host/scripts/release-formal-slot.sh`: extend the existing transport/runner, not a second deployment system. Resolve the actual runtime file, create exclusive private per-release copies, change only the model in each runtime copy and image/release/runtime-file binding in each interpolation copy. Require one unambiguous source/key, verify fully resolved image/model for both slots, and execute both actual image startup guards before production migration or app startup. Recheck running model after activation. Keep capacity gates unchanged.
- Preserve independent `backup/rollback.env` and `backup/rollback.runtime.env`, verify against the previous running image/model, include their hashes with existing backup checks, and use them for rollback instead of overwritten current pointers. Original runtime files stay intact. Old application health can recover, but **260215 is retired: AI_ROLLBACK=UNAVAILABLE**, not a usable AI recovery plan.
- `scripts/release-production.test.js` and the existing Release Gate Compose integration: exercise ambiguous keys, wrong image/model, untouched sources, rerun refusal and old-model rejection, plus both synthetic per-slot runtime configurations using the real image. No production credentials or model calls are used in CI.
- Existing release standard, exact candidate scope and generated dependency lock updated. Lock generator changed only the formal runner's hash; count remains 444 with zero unknown dependencies. New exact PR scope: 28 files. No dependency manifest/lockfile, business reply logic, permission, tenant or database change in this follow-up. DATABASE_CHANGE=NONE.

Local checks: 15/15 startup/release tests, 23/23 scope tests, shell syntax and secret scan PASS. Windows fixture path normalization and capacity-test migration command targeting were corrected after their first test failures; those failures were not ignored. New GitHub checks are required because startup/release assets changed; prior CI success is not claimed for this follow-up. Full production capacity snapshot remains the earlier 12.640 GiB / 89%; this round did not rescan capacity, purchase, expand, clean, send packages or modify production. The approved 260428 model and previously verified reply outputs remain unchanged.
