# Generalization Architecture V3

Status: shadow implementation. Default architecture remains `v2`.

## Responsibility boundary

- LLM: `UNDERSTAND`, then `REASON`, then write from validated state.
- Deterministic system: `VERIFY`, `DOWNGRADE`, `REJECT`, `FLAG`, `CONSTRAIN`, and `PROTECT`.

V2 extraction, Situation, Need, and Business Reasoning may be a baseline or observer. They are not V3's semantic source of truth and their output is never prepended to the V3 raw utterance.

## Data flow

`RAW UTTERANCE + ALLOWED CUSTOMER CONTEXT + BUSINESS PACK CONTEXT`

→ `LLM HOLISTIC INTERPRETATION`

→ exact-span/evidence/attribution validation

→ `LLM BUSINESS REASONING`

→ `V3StructuredValidator`

→ optional Arsenal authorization from a validated actionable Need

→ `LLM RESPONSE GENERATION`

→ `ResponseFactGuard`

→ visible output only when the `v3` candidate gate is explicitly enabled.

## Contracts

`HolisticInterpretationV3` contains the understanding summary, exact evidence spans, typed claims, unknowns, ambiguities, actors, targets, time, business meaning, possible needs, behavior, and confidence.

Facts and context facts require resolvable `evidenceRefs`. Unknown actor, target, or time is represented as `null`/unknown and is not completed from customer or Business Pack context.

`BusinessReasoningV3` consumes the validated interpretation. It produces signal, implication, causal claim IDs, risk, opportunity, decision, priority, action/no-action, actionable Need, marked conditional assumptions, and confidence.

## Invariants

1. `CONTEXT_CAN_CONSTRAIN_BUT_CONTEXT_CANNOT_INVENT`.
2. `FACT != JUDGMENT`.
3. Every explicit/context fact has a valid evidence chain.
4. Every causal basis and actionable Need cites validated claim IDs.
5. Conditional reasoning is allowed when the condition is explicit and the conclusion is not presented as current fact.
6. Validator code cannot add a claim, actor, target, Need, Situation, or causal story.
7. `actionableNeed=null` is a normal result and forces `NO_RECOMMENDATION`.
8. Arsenal never reads the raw utterance for lexical triggers; it consumes only a validated Need, allowed material IDs, and evidence-bound candidates.
9. The response reads only validated interpretation, validated reasoning, and validated Arsenal output.
10. Unsupported response facts trigger one safe regeneration; a second failure fails closed.
11. Shadow output cannot write Customer records, Action Logs, or messages and cannot change the visible V2 Advisor result.

## Feature flag

`MARKETCLAW_REASONING_ARCHITECTURE` supports:

- `v2` (default): existing official path only.
- `v3-shadow`: official output remains V2; V3 may compute diagnostic output when a provider is configured.
- `v3`: V3 can become visible only when `MARKETCLAW_V3_CANDIDATE_VALIDATED=true`, the V3 run succeeds, and the final response passes the fact guard. Otherwise it fails safely to V2.

No database schema or migration is introduced. Shadow evidence belongs in test/evidence artifacts, not customer facts.

