# Generalization Repair Architecture V1

Status: `APPROVED_FOR_MINIMAL_IMPLEMENTATION`  
Scope: deterministic local meaning pipeline, behavior selection, fact safety, retrieval authorization. No schema or migration.

## Minimal model

```ts
type FactStatus = "EXPLICIT_FACT" | "CONTEXT_BOUND_FACT" | "INFERRED_HYPOTHESIS" | "AMBIGUOUS" | "UNKNOWN";

type RecommendedBehavior =
  | "ANSWER" | "ACKNOWLEDGE" | "SUMMARIZE" | "STRUCTURE"
  | "ASK_CLARIFICATION" | "RECORD_FACT" | "RECORD_PRACTICE"
  | "RECORD_JUDGMENT" | "PROPOSE_NEXT_ACTION" | "NO_ACTION"
  | "ARSENAL_RETRIEVAL" | "FAIL_CLOSED";

type EventFrame = {
  id: string;
  sourcePropositionIds: string[];
  actor: string;
  action: string;
  object: string;
  target: string;
  condition: string;
  time: string;
  status: string;
  attribution: PropositionAttribution;
  factStatus: FactStatus;
  confidence: SemanticConfidence;
};

type UtteranceUnderstanding = {
  utteranceType: "QUESTION" | "REQUEST" | "STATEMENT" | "INSTRUCTION" | "DIALOGUE" | "FRAGMENT";
  propositions: BusinessProposition[];
  events: EventFrame[];
  factStatus: FactStatus;
  explicitNeed: string;
  inferredNeed: string;
  uncertainty: string[];
  missingInformation: string[];
  recommendedBehavior: RecommendedBehavior;
  retrievalAuthorized: boolean;
};
```

V1 deliberately reuses current propositions/meaning units. It adds only the missing control plane: informative event preservation, fact status, behavior selection, and retrieval authorization.

## Pipeline

1. Raw utterance enters `analyzeSalesSignals` unchanged.
2. Clause/proposition extraction retains informative statements even with unknown business subject. Context may suggest candidates but cannot turn an unknown actor/object into explicit fact.
3. Minimal event frames preserve actor/action/object/time/condition and exact explicit quantities. Unknown slots remain empty/unknown.
4. Utterance type and fact/practice/judgment classification are formed before legacy intents.
5. Behavior selection decides answer, acknowledge, structure, record, clarify, no-action, or fail-closed.
6. Need inference runs only after behavior selection. Hypotheses remain marked.
7. Arsenal authorization runs after validated need; record/acknowledge/structure behavior fails closed.
8. Advisor composition renders explicit content from provenance-bearing spans, then adds only the minimum safe clarification or next action.

## Answers to required design questions

1. Raw input reaches Advisor only after `UtteranceUnderstanding` is built in the shared analysis entrypoint.
2. Meaning is formed before response generation; legacy intent can enrich but cannot override a confident statement behavior.
3. A dedicated behavior selector uses utterance type, explicit meaning, uncertainty and fact status.
4. Arsenal is called after behavior and validated need, never directly from a surface topic flag.
5. Arsenal explicitly supports `NO_RECOMMENDATION` and defaults to it when authorization is absent.
6. Business Pack supplies allowed domain subjects/assets and approved-source availability, not fabricated utterance slots.
7. Customer context supplies labelled `CONTEXT_BOUND_FACT` candidates and reference resolution only when compatible with current text.
8. Current explicit propositions always outrank context; conflicts are exposed as uncertainty.
9. Unknown actor/object/target/time remain empty plus `missingInformation`; they are not copied from a document-wide fallback subject.
10. Inferences carry `INFERRED_HYPOTHESIS` and can only produce conditional/clarifying language, never customer facts.

## Minimal implementation slices

- Preserve informative unknown-subject clauses and robust quantity spans.
- Stop treating every past statement as problem experience.
- Gate quote/sample/delivery/replenishment request signals on question/request evidence.
- Add a behavior/retrieval authorization projection to `SalesSignalAnalysis` without DB changes.
- Compose statement replies from a short, provenance-preserving content summary plus safe action.
- Add abstract synthetic tests and consumed Round 4 regression; no Round 4 sentence enters product logic.

## Non-goals

No model/provider integration, no UI redesign, no CRM/WeCom changes, no schema, no case-specific lexicon, no fresh-holdout claim.
