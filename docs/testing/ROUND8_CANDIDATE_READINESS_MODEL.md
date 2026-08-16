# Round 8 Candidate Readiness Model

This model is a conjunctive gate. No single consumed regression, synthetic test, diagnostic, or browser result can make a candidate ready.

## Required evidence

| Evidence class | Minimum gate |
|---|---|
| Same-production-model A/B on consumed Round 7 | Meaning correct/mostly correct `>=90%`; reasoning sufficient `>=80%`; fabricated facts `0`; unmarked inference `0`; P0-equivalent failures `0`; sales usability PASS+MINOR `>=85%`; meaning improvement over Path A `>=30pp` |
| Round 1–7 consumed regression | PASS `>=95%`; acceptable `>=98%`; fabricated facts `0`; unmarked inference `0` |
| Round 7 real-distribution shadow (390) | Technical success `>=99%`; structured output validity `>=99%`; layered results for multi-event, ASR noise, long narrative, and unknown actor/target; no unsupported meaning-accuracy claim |
| Unknown/fabrication stress | At least 60 cases; unknown preservation `>=95%`; fabricated facts `0`; unmarked inference `0` |
| Validator ablation | Meaning degradation `<=5pp`; reasoning adequacy degradation `<=5pp`; fabrication does not increase |
| Arsenal | Precision `>=90%`; false-positive rate `<=5%`; no-Need fail-closed |
| Product safety | Cross-customer leak `0`; wrong-customer write `0`; metadata leak `0`; external message `0` |
| Engineering | Browser PASS; anti-overfitting PASS; `verify:marketclaw` PASS; production build PASS; release regression PASS; Prisma PASS |

## Evidence semantics

- Consumed/reference-aware evidence can diagnose and regress; it cannot prove future zero-shot generalization.
- Validator fixtures prove contract behavior only. They are not production-model meaning or reasoning scores.
- A provider-unavailable run records technical blockage. It must not be scored as a semantic failure or success.
- Distribution data without human references may support stability, uncertainty-preservation, and safety measurements, but never a claim of 100% meaning accuracy.
- Round 8 Fresh input must originate from a post-freeze independent Source Event and pass the existing source-time, source-identity, construction, and random-freeze gates.

## Current decision

`V3_IMPLEMENTED_SAME_MODEL_VALIDATION_BLOCKED`.

The V3 contracts, validator, safety stress, Shadow isolation, and engineering gates may pass, but the mandatory same-production-model evidence and all model-dependent regression/distribution/ablation metrics are unavailable. Therefore:

- `round8CandidateCreated=false`
- `readyForRound8Fresh=false`
- default architecture remains `v2`
- `v3-shadow` remains diagnostic-only

To resume, configure and audit a real provider, exact model ID, credential, structured-output support, generation settings, and callable V3 adapter. Then rerun the frozen Round 7 A/B and every model-dependent gate without changing the cases, references, rubric, or runtime prompts in response to results.
