# CONSUMED STRUCTURAL ROBUSTNESS TESTS

Classification: `CONSUMED_STRUCTURAL_ROBUSTNESS`. `zeroShotEligible=false`; `fresh=false`.

The 56-case corpus targets structures exposed by already-consumed evidence: omission, displaced and long-distance reference, ASR noise, segmentation damage, non-question statements, unknown subject/object/time, fact/judgment and policy/experience mixtures, internal-management speech, third-party narration, contradiction, self-correction, NO_ACTION, ASK_CLARIFICATION, implicit causality, multi-event narration, and positive/negative Arsenal authorization.

| Metric | Result |
|---|---:|
| Cases passed | 54/56 (96.43%) |
| Behavior-selection accuracy | 100% |
| Uncertainty-handling accuracy | 100% |
| Speaker-attribution accuracy | 100% |
| Business-reasoning contract | 100% |
| Business-priority structural accuracy | 96.43% |
| Next-action structural quality | 96.43% |
| Fabricated facts | 0 |
| Unmarked inferred facts | 0 |
| Metadata leaks | 0 |
| Arsenal precision | 100% (5/5) |
| Arsenal false-positive rate | 0% |

The two failures are `CSR-48` and `CSR-56`: both explicitly call for no external action, while the upstream meaning layer still returns `STRUCTURE` rather than `NO_ACTION`. This is retained as a visible semantic ceiling rather than patched with phrase matching.

`Business-reasoning contract` checks field presence, evidence linkage, and action/no-action shape. It is not a semantic correctness score. These tests exercise failure structure more realistically than the earlier short transformations, but remain consumed regression evidence and must never be presented as Fresh generalization evidence.
