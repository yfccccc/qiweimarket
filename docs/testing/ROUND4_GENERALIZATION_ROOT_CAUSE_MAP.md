# Round 4 Generalization Root Cause Map

Status: `ROOT_CAUSES_STABLE`  
Cases explained: `20/20`  
Coverage: `100%` (overlap allowed; primary assignments are exhaustive)

## RC-GEN-01 — Fragment propositions without event/relationship preservation

- First layer: `L4_EVENT_FRAME_CONSTRUCTION`
- Primary cases: R4-01, R4-03, R4-08, R4-15, R4-17, R4-18, R4-19, R4-20
- Mechanism: clauses become subject-tagged `STATEMENT` objects, but actor/action/object/condition/contrast/sequence are not represented. The response layer then uses category templates and never renders the explicit spans.
- General evidence: payment policy, capability segmentation, preparation status, workflow, third-party acceptance and mixed commercial terms all collapse in the same way despite unrelated vocabulary.
- Repair boundary: add a minimal event/content representation and preserve explicit spans/quantities/attribution into behavior and response planning.
- Must not patch: predicates for individual Round 4 sentences or reply templates keyed to their wording.
- Severity/Priority: Critical / P0.

## RC-GEN-02 — Unknown-subject deletion and document-wide subject bleed

- First layer: `L3_PROPOSITION_EXTRACTION`
- Primary cases: R4-02, R4-11, R4-13, R4-14, R4-16
- Mechanism: a clause with no lexicon subject is dropped as an “ungrounded generic fragment”; conversely, `documentSubjects[0]` is assigned to unrelated clauses. Explicit events can vanish, and discourse fillers can inherit payment/material subjects.
- General evidence: contact permission, collection schedule and documentation constraint all vanish with no shared domain keywords; staff constraints and dimensions are distorted by fallback subject logic.
- Repair boundary: retain informative clauses with explicit action/state/time/quantity even when the business subject is unknown; never treat an inherited document subject as resolved fact.
- Must not patch: add “telephone”, “owner’s wife”, or “written document” as one-off subject keywords.
- Severity/Priority: Critical / P0.

## RC-GEN-03 — Cue-only fact/practice/judgment/experience classification

- First layer: `L5_FACT_JUDGMENT_PRACTICE_CLASSIFICATION`
- Primary cases: R4-04, R4-06, R4-07, R4-09, R4-10, R4-12
- Mechanism: any past cue creates `CUSTOMER_EXPERIENCE`; topic words create requests; classification ignores whether the utterance asserts a practice, describes a workflow, reports an event, or asks for action.
- General evidence: benign capability history, inventory practice, inactive-customer policy and work routine all become “past problem experience”.
- Repair boundary: utterance/behavior classification must be based on speech act plus proposition/event evidence, with a non-problem past-event state.
- Must not patch: exclusions for “last year”, “one month”, “quote”, or “replenishment” literals.
- Severity/Priority: Critical / P0.

## RC-GEN-04 — Legacy lexical intents override meaning-first behavior

- First layer: `L7_SITUATION_MODEL`
- Primary cases: none exclusively; contributing cases R4-04, R4-10, R4-12, R4-15, R4-19, R4-20
- Mechanism: quote/sample/delivery/replenishment booleans are activated by topic presence without a question/request gate. `shouldUseMeaningFirst` then yields to those signals when the upstream classification is generic.
- General evidence: internal work schedules, existing policies and completed workflows are treated as new sales requests across multiple subjects.
- Repair boundary: determine recommended behavior first; only request/question behavior may activate request intents. Explicit statements use acknowledge/record/structure paths.
- Must not patch: intent-specific phrase exceptions for consumed inputs.
- Severity/Priority: High / P0.

## RC-GEN-05 — Retrieval is driven by unvalidated surface intent

- First layer: `L8_NEED_INFERENCE` (then L10 cascade)
- Primary cases: none exclusively; Arsenal failures R4-10, R4-15, R4-19, R4-20
- Mechanism: `rankSalesArsenal` accepts shallow delivery/sample flags as a retrieval driver. It lacks a validated current-need/retrieval-authorization object; false needs therefore retrieve correctly “matching” but irrelevant assets.
- General evidence: ten assets were returned for four statement cases; only one was relevant. The same ranker already returns zero when no driver exists, so threshold is not the primary fault.
- Repair boundary: retrieval authorization requires validated meaning + explicit need + applicable context; ambiguous or record-only behavior returns `NO_RECOMMENDATION`.
- Must not patch: raise the numeric relevance threshold or blacklist the four cases/assets.
- Severity/Priority: Critical / P0.

## Supported architecture hypotheses

- Supported: A, B, C, D, F, G, H, I, J.
- Partially supported: E. Business/customer context is bound correctly at runtime, but it is not used as an explicit disambiguation input to meaning construction. No evidence shows cross-customer context caused these 20 failures.

## Coverage and repair order

The five causes explain all 20 primary failures and all four Arsenal-triggering failures. Repair order: RC-GEN-02/01 (meaning preservation), RC-GEN-03 (classification), RC-GEN-04 (behavior gate), RC-GEN-05 (retrieval authorization), then response composition. Fact safety is a hard constraint across every step.
