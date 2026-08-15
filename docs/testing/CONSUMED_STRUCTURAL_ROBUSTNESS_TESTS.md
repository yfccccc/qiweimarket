# CONSUMED STRUCTURAL ROBUSTNESS TESTS

Classification: `CONSUMED_STRUCTURAL_ROBUSTNESS`. `zeroShotEligible=false`; `fresh=false`.

The 36-case corpus targets structures exposed by already-consumed evidence: omission, displaced and long-distance reference, ASR noise, segmentation damage, non-question statements, unknown subject/object/time, fact/judgment and policy/experience mixtures, internal-management speech, third-party narration, contradiction, self-correction, NO_ACTION, ASK_CLARIFICATION, and positive/negative Arsenal authorization.

| Metric | Result |
|---|---:|
| Cases passed | 36/36 (100%) |
| Behavior-selection accuracy | 100% |
| Uncertainty-handling accuracy | 100% |
| Speaker-attribution accuracy | 100% |
| Fabricated facts | 0 |
| Unmarked inferred facts | 0 |
| Metadata leaks | 0 |
| Arsenal precision | 100% (4/4) |
| Arsenal false-positive rate | 0% |

These tests exercise failure structure more realistically than the earlier short transformations, but remain consumed regression evidence and must never be presented as Fresh generalization evidence.
