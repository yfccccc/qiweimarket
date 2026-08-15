# Paraphrase Trap Audit

Classification: `CONSUMED_POST_REPAIR_ANALYSIS`; `zeroShotEligible=false`.

## Finding

V1 commonly converts the complete input into a subject list plus `multi-event`, then fills a family-level implication such as “combine facts before deciding priority.” This is safe but does not add case-specific decision value.

| Metric | Result |
|---|---:|
| Cases audited | 20 |
| Reasoning sufficient | 4 |
| Insufficient | 16 |
| Paraphrase-trap cases | 13 |
| Generic-advice cases | 14 |
| Wrong/misdirected rather than merely generic | 2 (`R6-15`, `R6-19`) |
| Correct deliberate ambiguity/no-action frame | 0 |

`summaryRatio` is high in the 13 trap cases because the selected signal is effectively “subject X contains one/multiple events.” `newBusinessInformationRatio` is low because the implication is copied from a broad family template rather than derived from relations among the facts. `decisionValueAdded` and `actionSpecificity` are low for all 16 insufficient cases.

## Mechanism

1. `dominantFamily` counts meaning-unit families; it does not rank evidence by decision value.
2. `familyReasoning` maps the winning family to one static implication and decision.
3. `actionFor` emits one of clarification/comparison/condition/default templates.
4. Every field is filled even when the input supports no meaningful risk, opportunity, decision, or action.
5. No semantic gate rejects a family template that is evidence-linked but commercially generic.

The result is `SCHEMA_COMPLETE` without `REASONING_SUFFICIENT`.

## New fact versus derived judgment

The repair must continue to prohibit new customer facts. It may, however, derive an explicitly marked commercial judgment from existing evidence. For example, “extra quote handoffs can reduce conversion” is a judgment derived from an explicit longer-process/lower-success relation; it is not a new historical fact and must not be written to customer facts.

## Root-cause decision

This is primarily a reasoning-architecture problem, not a prompt-tuning problem: the active path is deterministic and there is no enabled LLM prompt performing holistic reasoning. Meaning is sufficient for many cases because evidence spans retain the relevant clauses, but V1 does not compare or connect them. The repair therefore targets signal selection, causal implication, decision framing, optional fields, and a semantic quality gate. Existing Meaning safety and isolation remain unchanged.
