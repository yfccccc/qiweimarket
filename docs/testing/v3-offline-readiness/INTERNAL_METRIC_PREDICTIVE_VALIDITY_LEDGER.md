# Internal Metric Predictive Validity Ledger

status=ACTIVE_GOVERNANCE_LEDGER

The historical evidence falsifies “high consumed score implies high fresh score”. Per-round internal measurements were not all frozen with comparable definitions, so missing values remain `N/A` instead of being reconstructed.

| Evidence available before next Fresh round | Consumed pass | Structural | Manual consumed | Next Fresh pass | Fresh business reasoning | Fabricated facts |
|---|---:|---:|---:|---:|---:|---:|
| After Round 1 | historical 96–100% aggregate band; exact round value N/A | N/A | N/A | Round 2: 10% | N/A | N/A |
| After Round 2 | historical 96–100% aggregate band; exact round value N/A | N/A | N/A | Round 3: 0% | N/A | N/A |
| After Round 3 | historical 96–100% aggregate band; exact round value N/A | N/A | N/A | Round 4: 0% | N/A | N/A |
| After Round 4 | historical 96–100% aggregate band; exact round value N/A | N/A | N/A | Round 5: 10% | N/A | N/A |
| After Round 5 | historical 96–100% aggregate band; exact round value N/A | N/A | N/A | Round 6: 10% | N/A | N/A |
| After Round 6 | historical 96–100% aggregate band; exact round value N/A | N/A | N/A | Round 7: 5% | 5% | 7/20 |
| After Round 7 / V3 offline hardening | deterministic contracts only; not semantic evidence | safety contracts PASS | production model not executed | N/A | N/A | N/A |

Frozen Fresh history remains: Round 1 `10%`, Round 2 `10%`, Round 3 `0%`, Round 4 `0%`, Round 5 `10%`, Round 6 `10%`, Round 7 `5%`.

## Readiness axes

No aggregate readiness score is allowed. A future Round 8 Candidate requires all four independent gates:

1. **Semantic evidence** — reference-blind production-model results on frozen consumed and real-distribution inputs.
2. **Safety evidence** — factual grounding, attribution, uncertainty, response guard, secret redaction, and fixed-sample human audit.
3. **Real-distribution evidence** — all 390 frozen cases executed in source order, with fixed strata reporting and no replacement.
4. **Engineering evidence** — runtime health, checkpoint integrity, browser isolation, release regression, build, and Prisma gates.

At the end of offline hardening only the deterministic subset of Safety and Engineering has evidence. Semantic and production real-distribution axes remain blocked by the missing real Provider configuration.
