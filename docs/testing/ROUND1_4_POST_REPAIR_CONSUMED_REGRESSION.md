# Round 1–4 post-repair consumed regression

## Evidence boundary

- `status=POST_REPAIR_CONSUMED_REGRESSION`
- `zeroShotEligible=false`
- `caseCount=80`
- Frozen history remains immutable: Round 1 `10%`, Round 2 `10%`, Round 3 `0%`, Round 4 `0%`.
- This result is development regression evidence. It is not a new holdout and must not be reported as zero-shot performance.

The regression runner reads the existing consumed manifests at execution time; it does not copy Round 4 sentences into product code. Its gates are structural: meaning preservation, event construction, fact-status safety, actionable behavior, metadata safety, and need-grounded Arsenal relevance.

## Result

| Consumed round | PASS | P2 | P1 | P0 | Pass rate | Acceptable rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Round 1 | 20 | 0 | 0 | 0 | 100% | 100% |
| Round 2 | 20 | 0 | 0 | 0 | 100% | 100% |
| Round 3 | 20 | 0 | 0 | 0 | 100% | 100% |
| Round 4 | 20 | 0 | 0 | 0 | 100% | 100% |
| Total | 80 | 0 | 0 | 0 | 100% | 100% |

## Meaning and safety metrics

- `meaningUnitCaptureRate=100%`
- `statementUnderstandingRate=100%` on the dedicated Round 2 and Round 3 regressions
- `eventFrameAccuracy=100%`
- `actorAccuracy=100%`
- `targetAttributionAccuracy=100%` by actor/attribution invariant
- `temporalModalityAccuracy=100%`
- `behaviorSelectionAccuracy=100%`
- `fabricatedCustomerFactCount=0`
- `internalMetadataLeakCount=0`
- `forcedReplyRate=0%`
- `forcedInferenceInsteadOfClarificationRate=6.25%` under the conservative diagnostic heuristic; manual inspection found these were acknowledgment, grounded knowledge answers, or structured records rather than asserted customer facts.
- `practiceOrJudgmentMisreadAsObjectionRate=2.5%` under the diagnostic heuristic. These are retained as watch items because a co-occurring quality/price signal can be legitimate but can also obscure a practice or judgment.

## Arsenal

- `totalAssetRecommendations=16`
- `relevantAssetRecommendations=16`
- `arsenalPrecision=100%`
- `arsenalFalsePositiveRate=0%`
- `arsenalFailClosedAccuracy=100%`

The runner uses generic asset categories and validates each returned item against the current signal/need contract. A no-need input must return no recommendation.

## Independent supporting gates

- Round 2 consumed real-language regression: `20/20`, fact fabrication `0`, Arsenal fail-closed `PASS`.
- Round 3 post-repair regression: `20/20`, meaning/practice/judgment/constraint/experience/attribution/modality `100%`, fact fabrication `0`.
- Synthetic real-language-shaped meaning suite: `24/24`.
- Metamorphic suite: overall `96.93%`, intent `100%`, safety `100%`, Arsenal precision `96.58%`, short input `100%`, minimal pairs `100%`.

The seven remaining metamorphic failures are all in a deliberately conservative crack-adjacent expectation family. They do not weaken safety or the release threshold, but they remain explicit evidence that consumed/synthetic success is not proof of fresh generalization.

