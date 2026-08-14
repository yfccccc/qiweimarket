# REAL_LANGUAGE_ARCHITECTURE_AUDIT

Sequence: `REAL_LANGUAGE_SEMANTIC_REBUILD_SEQUENCE_01`

Classification: architecture audit and development evidence. This document does not create or consume a Fresh Holdout.

## Frozen reality

`FRESH_HOLDOUT_ROUND_02` remains immutable: 20 cases, PASS 2, P2 1, P1 17, P0 0, zero-shot pass rate 10%, acceptable rate 15%, generalization assessment `GENERALIZATION_NOT_READY`. Post-rebuild development regression results must never replace that first-pass record.

## Before

The semantic frame could already identify a subject, polarity, temporal scope, grounding requirement, and some delivery or trust semantics. The downstream chain nevertheless treated the 44 intent booleans as the effective admission gate:

1. `genericFallbackTriggered` only tested legacy signal/intent booleans. A recognized subject with no legacy boolean still became fallback.
2. `salesGuidance` used `intents.length === 0` as “current information is insufficient.”
3. Statement-shaped customer language was structurally disadvantaged because the taxonomy was optimized for questions, requests, and objections.
4. `primaryIntent=null` discarded useful semantic information at the action layer even though the frame retained it.
5. Multi-intent storage preserved secondary labels but did not represent multiple propositions or their relationships.
6. Approved-source detection depended on legacy enterprise/product patterns, so understood capability questions could still report no source gap.
7. Future/conditional risk could flow into a legacy cracking branch whose customer reply was phrased as an occurred event.
8. Arsenal precision remained strong because recommendation thresholds were fail-closed; this was a success to preserve.

Root cause: the product had a semantic preprocessor but an intent-first decision boundary.

## After

The compatibility chain is now:

`MeaningUnit[] + BusinessImplication[] + SemanticFrame + CustomerContext + Grounding/KnowledgeRoute + optional Intent -> Advisor`

- Intent remains backward-compatible and can be empty.
- Meaning units preserve statements, practices, judgments, constraints, experiences, rejection, willingness, trial intent, status, risk, and knowledge queries.
- Clause extraction can emit several propositions from one oral statement and inherit bounded document subjects across adjacent clauses.
- Customer-explicit units and `businessImplications` are separate objects; every implication is marked `inference=true`.
- Modality differentiates actual past/current from expected future, conditional, hypothetical, and possibility.
- Knowledge routing distinguishes general knowledge, enterprise capability, current customer fact, and hybrid questions.
- Advisor reads meaning before falling back and returns an executable next step even when `primaryIntent=null`.
- Enterprise guarantees expose `approvedSourceGap` plus `missingSourceSubjects`; missing evidence no longer erases understood meaning.
- Arsenal continues to allow zero recommendations and retains its high threshold.
- No persistent customer fact, BattleRecord, action, or outgoing message is written by this analysis layer.

## Compatibility and residual risk

The legacy 44-intent API was not expanded and was not removed. Existing callers continue to receive intents and semantic signals, while new callers can consume meaning units and implications. The deterministic extractor is intentionally compact and compositional, but remains a bounded language layer rather than a general language model. Therefore the rebuild is eligible only for a new frozen Fresh Holdout, not a controlled team pilot.
