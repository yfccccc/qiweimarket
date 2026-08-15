# Business Reasoning Layer V2 Architecture

## Objective

V2 replaces schema-filling with salience-first reasoning. Its first question is `WHAT MATTERS MOST?`, not `HOW DO I FILL EVERY FIELD?`.

## Contract

```ts
type BusinessReasoningV2 = {
  understandingConfidence: "HIGH" | "MEDIUM" | "LOW";
  primarySignal: {
    evidenceIds: string[];
    summary: string;
    whyItMatters: string;
  } | null;
  secondarySignals: Array<{
    evidenceIds: string[];
    summary: string;
  }>;
  businessImplication: {
    implication: string;
    causalBasis: string;
    confidence: "HIGH" | "MEDIUM" | "LOW";
  } | null;
  primaryDecisionPoint: string | null;
  priority: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  nextBestAction: {
    action: string;
    whyNow: string;
    expectedEffect: string;
  } | null;
  noActionReason: string | null;
  risks: string[];
  opportunities: string[];
  assumptions: string[];
  quality: BusinessReasoningQualityResult;
};
```

Optional fields are intentional. V2 must not fabricate risk, opportunity, decision, or action merely to complete a schema.

## Reasoning flow

1. Build evidence-bound signal candidates from propositions, events, meaning units, explicit relations, and already-derived business implications.
2. Identify general decision mechanisms such as conversion funnel, decision authority, process bottleneck, commercial viability, deadline buffer, service economics, relationship loss, commitment exposure, channel allocation, or deliberate no-action.
3. Rank candidates by decision impact, urgency, reversibility, evidence strength, and resource cost. This is ordered judgment, not a mechanical numeric business score.
4. Select exactly one primary signal. Preserve useful secondary signals without letting them dilute the decision.
5. Produce an explicit causal basis. If no causal basis is supported, return a short shallow result or no-action rather than generic advice.
6. Frame the decision changed by the evidence.
7. Choose the smallest specific action that improves that decision, or `NO_ACTION`.
8. Run the semantic quality gate before visible guidance consumes the result.

## Priority selection

Priority considers, in order:

1. irreversible safety/commitment/quality/delivery exposure;
2. a current conversion or margin gate;
3. a time-critical blocker;
4. high recurring resource or opportunity cost;
5. strategic relationship/channel value;
6. reversible observation or low-confidence information.

The selector must prefer the signal that changes a decision now. A high-impact subject with no current decision can correctly yield `NONE` or `LOW`.

## Safe conditional reasoning

Unknown facts remain unknown. When evidence supports only a conditional judgment, V2 records the condition in `assumptions` and phrases the implication conditionally. It never promotes an assumption to `FACT` or customer state.

## Quality gate

`BUSINESS_REASONING_QUALITY_GATE` evaluates contract validity and semantic business value separately. `ADEQUATE` requires a real signal, a non-generic causal implication, a decision frame, a specific action or justified no-action, evidence grounding, and no over-interpretation/fabrication. `STRONG` additionally requires correct priority and high-leverage action under competing signals.

Shallow reasoning may remain available internally for explanation, but it must not overwrite stronger explicit-intent guidance and must never count toward the Round 7 candidate semantic gate.

## Implementation boundary

- Preserve Meaning extraction, fact safety, attribution/uncertainty fields, customer isolation, Arsenal authorization, Action Log, and browser flows.
- Replace only V1 signal selection, implication construction, priority/action selection, and guidance application.
- Allow a small response-composition change only to consume V2 when quality is `ADEQUATE` or `STRONG`.
- Do not add Round 6 IDs, complete sentences, unique names, special numbers, or case-specific branches.
- Do not introduce a provider, database schema, migration, UI, or new infrastructure.

## Implementation gate

Satisfied before product-code work:

- 20/20 cases re-read from canonical, raw browser, grading, trace, and current V1 output.
- 16/16 insufficient cases have one primary failure.
- Top mechanisms cover 81.25%.
- Root cause is signal/causal/decision architecture, not missing fields.
- Safety, no-case-patch, and optional-field boundaries are explicit.
