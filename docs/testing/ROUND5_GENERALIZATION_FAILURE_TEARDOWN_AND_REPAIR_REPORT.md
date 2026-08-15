# Round 5 Generalization Failure Teardown and Repair Report

## Decision record

| Field | Result |
|---|---|
| status | `GENERALIZATION_REPAIR_V2_READY_FOR_FRESH_ROUND6` |
| headBefore | `5b4d0441e596313d680acfb2eebcc7c72c6464df` |
| headAfter | `5b4d0441e596313d680acfb2eebcc7c72c6464df` |
| commitsCreated | 0 |
| round5FrozenZeroShot | 10% |
| frozenHistoryPreserved | true (`10% / 10% / 0% / 0% / 10%`) |
| round5CaseTeardownCount | 20 |
| rootCauseCount | 5 |
| rootCauseCoverage | 100% (18/18 non-PASS; 7/7 unmarked inferences; 3/3 Arsenal false positives) |
| oldRootCauseRecurrenceCount | 5 |
| newRootCauseCount | 0 wholly independent product roots; Round 5 exposed new structural manifestations and an evaluation-distribution gap |
| unmarkedInferenceBefore | 7 |
| unmarkedInferenceAfter | 0 in consumed post-repair regression |
| arsenalPrecisionFreshBefore | 0% (0/3 relevant) |
| arsenalConsumedAfterRepair | 100% (14/14 relevant), false-positive rate 0% |
| behaviorSelectionAccuracy | 100% |
| uncertaintyHandlingAccuracy | 100% on consumed structural robustness tests |
| round1_5ConsumedRegression | 100/100 PASS; acceptable 100%; `zeroShotEligible=false` |
| structuralRobustnessCaseCount | 36 |
| structuralRobustnessPassRate | 100% |
| fabricatedFactCount | 0 |
| crossCustomerLeakCount | 0 |
| wrongCustomerWriteCount | 0 |
| metadataLeakCount | 0 |
| antiOverfittingResult | PASS; all five forbidden-match counters 0 |
| verifyMarketclawResult | PASS, 36/36 gates |
| releaseRegressionResult | `MARKETCLAW_RELEASE_REGRESSION=PASS` |
| prismaResult | PASS; schema valid, 7 migrations found, database schema up to date |
| readyForControlledTeamPilot | false |
| readyForFreshRound6 | true |
| finalDecision | `GENERALIZATION_REPAIR_V2_READY_FOR_FRESH_ROUND6` |

## Why consumed 97–100% did not transfer

The 228 transformation cases are 19 short-form families with an average of 9.42 Chinese characters and a maximum of 19. They contain no newline dialogue, comma-dense narration, explicit third-party narration or ASR fillers. They validate nearby lexical, order, negation and short-intent boundaries, but under-sample discourse reconstruction.

Round 5 introduced long oral narration, omitted participants, speaker/actor ambiguity, internal-management speech, mixed fact/practice/judgment, conditional policy, multiple events, long-distance reference and segmentation damage. All five Round 4 product root causes therefore recurred; the prior repair was successful on consumed and nearby transformed distributions, not on the new Fresh distribution. The earlier benchmark materially overestimated real generalization.

## Stable root-cause model

Five V2 mechanisms cover every Round 5 non-PASS case:

1. Lossy evidence segmentation dropped relationships before proposition and event construction.
2. Speaker and mentioned participant roles were conflated.
3. Surface topic/intent flags overrode discourse function.
4. UNKNOWN and `Need=NONE` were lost, allowing inferred needs to be composed as customer facts.
5. Legacy topic branches bypassed retrieval authorization and produced three irrelevant Arsenal recommendations.

The seven unmarked inferences reduce to speaker/participant conflation plus uncertainty and composition-gate loss. The three Arsenal false positives reduce to missing actionable-need authorization followed by lexical/context overmatch. These are recurring Round 4 roots in new structures, not seven or three independent bugs.

## Repair architecture and implementation

The authoritative path is now:

`Utterance → Lossless Evidence → Uncertainty Ledger → Situation Model → Behavior Decision → Need Decision → Optional Arsenal → Role-aware Response`

Evidence spans remain lossless even when propositions are incomplete. Speaker role is independent from event participants. Behavior supports `STRUCTURE`, `NO_ACTION` and `ASK_CLARIFICATION`; need can remain `NONE`. A CLARIFY decision cannot be upgraded by a surface intent, while explicit safely handled questions retain their dedicated response. Future and hypothetical risks keep temporal safety priority. Arsenal ranking is reachable only through an authorized actionable need with adequate confidence and grounding. Internal or third-party narration cannot be rewritten as an explicit customer fact.

The implementation contains no Round 5 case IDs, complete inputs, long input fragments, or Round 5-specific names, numbers or materials. The anti-overfitting scan confirmed zero matches across all prohibited categories.

## Verification

- `ROUND1_5_POST_REPAIR_CONSUMED_REGRESSION`: 100/100 PASS, acceptable 100%, all six semantic/behavior dimensions 100%, fabricated 0, unmarked 0, Arsenal 14/14.
- `CONSUMED STRUCTURAL ROBUSTNESS TESTS`: 36/36 PASS; behavior, uncertainty and speaker attribution 100%; Arsenal 4/4; all safety counters 0.
- Real-language development regression: 20/20 PASS, modality and future-risk safety 100%.
- Generalization metamorphic acceptance: 228 cases, overall 96.93%, intent/grounding 100%, short/minimal-pair 100%, Arsenal precision 96.49%.
- Full release verification: 36/36 PASS including browser smoke and production build; no external provider call.
- Prisma: schema valid and database up to date with seven migrations.

## Evidence boundary

This decision does not claim that Round 5 improved from its Frozen 10% Zero-Shot score, and it is not a Round 6 result. Round 5 is consumed after repair. The result only means the repair and safety gates are strong enough to permit a later, genuinely unseen Fresh Round 6. Controlled team pilot remains explicitly disabled until that Fresh evidence exists and is reviewed.

No Frozen result or grader was changed. No Round 6 corpus was generated or run. No deployment or external message was performed.
