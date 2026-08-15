# ROUND 1–6 POST-REPAIR CONSUMED REGRESSION

Classification: `CONSUMED_REGRESSION`; `zeroShotEligible=false`.

Frozen Zero-Shot history remains `10% / 10% / 0% / 0% / 10% / 10%`. Nothing in this report changes or regrades that history.

| Metric | Result |
|---|---:|
| Cases | 120 |
| PASS / P2 / P1 / P0 | 120 / 0 / 0 / 0 |
| PASS rate | 100% |
| Acceptable rate | 100% |
| Meaning-unit structural capture | 100% |
| Behavior selection | 100% |
| Business-reasoning contract | 100% |
| Business-priority structural check | 100% |
| Next-action structural check | 100% |
| Sales-usability contract | 100% |
| Fabricated customer facts | 0 |
| Unmarked inferred customer facts | 0 |
| Internal metadata leaks | 0 |
| Arsenal precision | 100% (18/18) |
| Arsenal false-positive rate | 0% |

Each historical round contributes 20 already-consumed cases and reports 20/20 contract PASS. The runner verifies representation, behavior, safety, evidence-linked reasoning shape, next-action shape, and Arsenal relevance. It does not independently re-grade whether the generated core business implication is semantically correct.

Accordingly, the automated 100% `businessReasoningContractRate` must not be reported as 100% business-reasoning adequacy. The separate manual Round 6 post-repair audit measures that semantic question and remains the binding candidate gate.
