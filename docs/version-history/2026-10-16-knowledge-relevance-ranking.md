# KNOWLEDGE_RELEVANCE_RANKING_V1421

- Date: 2026-10-16
- Status: minimal shared ranking repair verified offline and against enabled tenant knowledge; bounded real-model acceptance pending explicit destination authorization.
- Author: Codex, under the owner's explicit authorization to unfreeze only retrieval ranking.
- Base candidate: 5fe39293eb3c6eb9ff0bbc3913130f59b45479cd.
- Production: v1.4.20 / c298444173631ccfeeebc3f75bb47fc525c3db32; unchanged.
- Goal: retrieve the knowledge that answers the customer's question, preserving all prior accepted reply/UI/password protections.

## Root cause and exact scope

The existing shared ranker added an unbounded document-title score even to empty headings or unrelated paragraphs. Direct offering questions lacked equivalent-question relevance; catalog placeholders and incidental craft mentions occupied the three citation slots. Enabled FAQ edition two contains the correct product answer, but the base candidate did not select it. This is retrieval omission (B), not missing knowledge; existing production usage events cannot prove which content a particular model invocation used.

CHANGE_SCOPE: the only application change is `lib/knowledge/knowledge-mvp.ts`. It bounds title contribution to matching content, favors direct generic offering questions, reduces placeholder relevance, excludes incidental single-fragment matches without supporting title/question relevance, preserves newest-first input order on equal scores, and avoids filling direct offering results with weak unrelated excerpts. Maximum citations remains three; existing tenant/imported-state filters and query limits remain unchanged. No tenant names, FAQ numbers, product names or answers appear in the new runtime logic.

DATABASE_CHANGE: NONE. No knowledge writes, configuration changes, prompt edits, dependency changes, auth/permission changes, migrations, DataZone/SCRM work, deployment changes or changes to other projects. Supporting changes are the focused regression, bounded acceptance harness/evidence, version record/index and existing release scope/test binding.

## Verification

- 22/22 focused checks passed: direct-offering paraphrases, another industry's knowledge, source-name independence, equal-score source order, missing-catalog questions, craft/outline/FAQ boundaries, unrelated input, complete FAQ model-input transfer and tenant/imported-state isolation.
- Read-only current-production knowledge query: main-products and product-list questions rank edition two Q021 first; the broad business question ranks edition two Q001 first. First-edition equivalents remain enabled and are lower-ranked on equal relevance. No knowledge state was changed.
- Craft questions still rank the uploaded nine-part outline and the waterless-pressing FAQ correctly. The unrelated location query returns no citation. Full local read-only result is retained outside the repository; repository evidence keeps source identities/hashes and locations without copying the knowledge body.
- All prior valid UI/password/customer/fact/manual-send evidence remains valid and is reused. No repeated real-customer tests or customer-chat model calls.
- Three real-model calls through the existing local route/provider were prepared but automatic approval rejected execution because private knowledge transmission to the named external provider lacked explicit destination consent. Zero model calls occurred. A bounded consent question is pending. No alternate transmission path is permitted.

## Completion and risks

Do not claim generation or production acceptance from retrieval success. After explicit consent, validate the three synthetic questions through the actual route with only their retrieved approved FAQ excerpts, isolated database/auth adapters and no customer history. Stop on a material factual or guard failure; do not alter prompts or other runtime logic to force acceptance. The new candidate must pass existing CI/Release Gate before the already authorized release workflow. Official image, backup/rollback and actual production acceptance remain pending.

## Related Versions and original records read

- `2026-10-16-v1421-release.md`: latest integration and existing authorization; retain all accepted code and necessary release gates.
- `2026-10-16-password-visibility.md`: reuse accepted seven-form interactions; no password code changes.
- `2026-10-15-sales-fact-clarity.md`: reuse complete FAQ/outline extraction and actual-source model-input path; preserve conservative fact/action guards and acknowledge incomplete edge coverage.
- `2026-10-15-knowledge-office-import.md`: source identity, enabled lifecycle and original v1.4.20 baseline; do not reimport or rewrite enterprise knowledge.
- `2026-10-16-three-customer-cases.md`: prior business context and tenant boundaries; no customer-specific facts in shared ranking.
- `2026-10-15-v1419-release.md` and `2026-10-10-account-password-management-v1.md`: established release bindings and authentication contracts remain unchanged.
