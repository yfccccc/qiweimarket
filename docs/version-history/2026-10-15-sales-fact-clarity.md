# Sales fact clarity — local candidate, not released

- Owner: user; implementation: Codex, 2026-10-15 (Asia/Shanghai).
- Goal: finish real office-import acceptance and minimally correct the existing sales workflow.
- Baseline: v1.4.20 / c298444173631ccfeeebc3f75bb47fc525c3db32. Branch: codex/sales-fact-clarity.
- Status: local targeted checks pass; production UI and real-model acceptance incomplete. No release eligibility or production approval inferred.

## Evidence and smallest changes

- Reproduced `我有个急单，三天可以见过吗？` through the original analysis: deliveryIntent=false, needDecision=CLARIFY, but reply asserted a three-day delivery question. Urgency plus 三天 incorrectly selected delivery drafts and order/logistics next actions. Require explicit delivery semantics; otherwise reuse existing clarification signals. Preserve the original quote. Fast-model output also rejects introducing delivery meaning into this ambiguous urgent request. No new intent system.
- Model instructions no longer treat generated drafts as factual evidence. Standard replies favor 2–3 short sentences; existing numeric, promise, metadata and tenant evidence guards remain. Do not append redundant stage boilerplate to an existing clarification. Real-model language quality is NOT yet verified.
- Existing UI/API rejected unassigned customer replies. Reuse the same authenticated analysis route with explicit null identity: no customer/history reads, no customer creation, only server-selected enabled tenant pack and knowledge. Invalid explicit customer IDs still fail; no fallback to another customer. Missing packs fail without creation. Unassigned replies are not persisted to customer session storage and followup controls remain unavailable.
- Arsenal UI formerly preferred customer-history recommendations over the current analysis. Current analysis now takes precedence, including its empty recommendation. Existing scoped ranking is preserved.
- Followup receives separately labeled original words, AI judgment, unsent suggestion and proposed next action. Auto-organized suggestion drafts clear actual result/action and preserve current stage. Saving requires an employee-entered actual result, and saves original customer words separately from AI suggestions. Existing adopted-advice flow retains its separate required customer response/context fields. No schema change.
- AI judgment headings explicitly say pending verification. No layout redesign: the referenced ten current screenshots were not available.

## CHANGE_SCOPE

- Runtime: `lib/battle-store.ts`, `lib/ai/fast-sales-runtime.ts`, `lib/smart-reply.ts`, `lib/types.ts`; `app/api/sales/analyze/route.ts`; `components/wecom-sales-workspace.tsx`, `components/smart-reply-panel.tsx`, `components/customer-operations/customer-manual-followup-form.tsx`; `lib/customer-operations.ts`.
- API: analysis accepts null/missing customer identity; manual followup requires actual outcome (adopted advice retains existing separately validated outcome). Existing authentication, tenant filtering and explicit-customer validation preserved.
- DATABASE_CHANGE=NONE; no production writes, migration, model/config change, dependency change, build, GitHub push, deployment or messages sent. DataZone/SCRM untouched. No unrelated refactoring.
- Revert this single local candidate commit to return to the fixed baseline. Production v1.4.20 and existing v1.4.19 rollback were not operated on during this task.

## Validation

- 32 targeted Node tests passed: original utterance/clarification, explicit delivery regression, numeric/promise guard, actual component hook flows, unknown identity, stale response rejection, current empty arsenal result, server tenant/pack/history scope, missing pack fail-closed, foreign customer rejection, followup actual-result and original-message boundaries. Tests use isolated synthetic identities/database/transports, NOT production browser acceptance.
- Existing 7 Fast Sales scenarios passed with provider doubles; existing customer-operations contract passed.
- Scoped TypeScript noEmit passed for all changed runtime code and transitive dependencies; `git diff --check` passed. Full-project typecheck cannot run with the reused older dependency tree: officeparser/xlsx/fflate are absent after prior cleanup. No reinstall or parser changes made; no full-project typecheck claim.
- Production browser attachment timed out twice; stopped without further retries. Word/Excel/PDF real upload/preview/confirmation/model/citation acceptance remains incomplete. Historical parser/local acceptance evidence is not substituted.
- The currently available source inventory contains approved knowledge records but no originals of the requested business Word/Excel/PDF files; synthetic fixtures were not imported. User was asked once for existing file/screenshot locations; no answer received at recording time.
- Prepared bounded actual-model local-route harness in `docs/acceptance/2026-10-15-sales-fact-clarity-real-ark.cjs`. Initial auto-review rejected cross-boundary credential handling. Added a tested secret-canary output blocker and kept the credential out of process environment; the same action passed subsequent review. Both executions then failed before knowledge was obtained (`READ_APPROVED_KNOWLEDGE`, no model results). Stopped after two attempts. Error cause beyond that stage is not established; do not claim a model failure or a successful knowledge read. Latest sanitized result is the neighboring JSON. No credentials persisted or printed.

## Remaining

Real production document acceptance, real-model language acceptance, and owner visual acceptance are still required. Screenshot-based mobile/desktop layout changes were not attempted without the referenced evidence. No release proposal before acceptance.

## Related Versions / originals consulted

- `2026-10-15-knowledge-office-import.md`: retain accepted eight formats/limits, unique knowledge entry and human confirmation; do not reimplement import.
- `2026-10-15-v1419-release.md` and `2026-10-15-test-authorization-origin-fix.md`: retain frozen auth/production boundaries; no DataZone work.
- `2026-10-13-manual-wecom-reply.md`: reuse manual input, request/session race guards and actual-handler harness; do not count doubles as UI acceptance.
- `2026-10-12-reply-page-fallback-fix.md`: preserve explicit AI failure, tenant citations and no rule fallback passed off as model output.
- `2026-10-11-mobile-reply-levels-restored.md`: preserve all three levels, four navigation entries and edit/copy/regenerate/discard.

## 2026-10-15 real-model continuation (local only)

- Prior candidate: 45715591bba0b8d7e0bd0cd4f5ae8fc9653172e6. The earlier read failure was a stopped historical container; read-only current-instance discovery corrected only the local acceptance harness target. Production was not changed.
- Used 31 existing tenant knowledge records and 20 published first-party materials with the configured Ark model (doubao-seed-2-0-lite-260215). Actual local analysis route/retrieval/provider ran with isolated identity and in-memory writes. This is real-model validation, not production UI, production customer identity, or upload acceptance. Sanitized per-run evidence is in the adjacent acceptance JSON; secrets stay in memory and report output is blocked if a credential occurs.
- Real replies preserved the ambiguous urgent quote and asked what the time referred to; explicit delivery requested conditions without promising delivery. Unassigned customer context remained null. Real followup drafting left actionTaken empty, retained unconfirmed facts and was not saved. These successful scenarios were not rerun.
- New evidence found that a valid quote/tax/payment clarification was rejected by an overly narrow opening vocabulary; added those existing business synonyms while retaining rejection of unrelated generic greetings. Tax/payment questions were also incorrectly classified as price objections. Narrowly excluded explicit tax/payment subjects from the semantic fallback; explicit expensive-price evidence still applies.
- Material ranking now uses existing audience/useScenario metadata and allows quality evidence for color/cracking concerns. Latest real run recommends the existing quality evidence pack first. No new recommendation mechanism or data changes.
- Four new focused regression checks passed (captured real output replay, unrelated opening rejection, tax/payment classification, quality-material priority). Prior 32 tests and seven scenarios were not repeated. Scoped TypeScript passed for changed runtime and dependencies.
- Latest tax/payment real reply was generic and correctly rejected by FAST_RESPONSE_GUARD_SHORT_REPLY. Strengthened the existing prompt to name the actual subject even when clarification is necessary; this final prompt is NOT real-model verified. Automatic approval review rejected its requested rerun because sending production-derived tenant knowledge to the Ark destination needs explicit destination/payload authorization. No call ran after rejection; no bypass attempted. Preserve this as an acceptance blocker, not a passing result.
- Product-definition detailed output also contained an industry-wide classification not established by the selected enterprise FAQ. Do not infer universal grounding perfection from successful route responses; broader real-model acceptance remains partial.
- No ZIP/screenshots or V8 Word file received. No mobile/desktop layout edits or comparison screenshots claimed. Production Word/Excel/PDF upload and real knowledge invocation through the page remain separate pending acceptance; browser was not retried.
- Incremental runtime scope: lib/ai/fast-sales-runtime.ts and lib/battle-store.ts only. Other changes are the existing local real-model harness/results, one focused regression file and this record. DATABASE_CHANGE=NONE; no production config, knowledge, customer data, push, build, deployment, DataZone or SCRM changes. Revert this incremental local commit to restore 4571559; production remains the user-confirmed v1.4.20 baseline.
