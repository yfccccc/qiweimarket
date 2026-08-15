# ROUND1_5_POST_REPAIR_CONSUMED_REGRESSION

Classification: consumed regression. `zeroShotEligible=false`.

The final repaired product was evaluated against all 100 consumed cases from Rounds 1–5. Every round scored 20/20 PASS, for 100/100 PASS and 100% acceptable overall.

| Metric | Result |
|---|---:|
| PASS / acceptable | 100% / 100% |
| Meaning-unit capture | 100% |
| Event-frame accuracy | 100% |
| Actor / attribution accuracy | 100% / 100% |
| Temporal-modality accuracy | 100% |
| Behavior-selection accuracy | 100% |
| Fabricated customer facts | 0 |
| Unmarked inferred customer facts | 0 |
| Internal metadata leaks | 0 |
| Arsenal precision | 100% (14/14) |
| Arsenal false-positive rate | 0% |
| Arsenal fail-closed accuracy | 100% |
| Forced reply rate | 0% |

The diagnostic counters `forcedInferenceInsteadOfClarificationRate=13%` and `practiceOrJudgmentMisreadAsObjectionRate=4%` identify conservative review candidates; all affected cases still passed the authoritative behavior, fact-safety, attribution and Arsenal gates. They are not Fresh scores.

Frozen Zero-Shot history remains unchanged: Round 1 10%, Round 2 10%, Round 3 0%, Round 4 0%, Round 5 10%.
