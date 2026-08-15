# Consumed Business Reasoning Structural Tests

## Contract

- `zeroShotEligible=false`; `fresh=false`.
- These are cross-case structural business-reasoning tests, not Fresh holdout evidence and not paraphrases of a held-out answer key.
- Each adequate case must pass the V2 semantic quality gate, bind judgment statements to proposition evidence, select the expected dominant mechanism/priority, and align the visible guidance with the V2 decision.

## Coverage

The 60-case corpus covers 25 observed mechanisms across price objections, margin viability, quote chains, conversion funnels, recurring quality loss, delivery deadlines and commitments, customer segmentation and lifetime value, uneconomic service, production loss, material utilization, standardization versus customization, process bottlenecks, follow-up opportunity cost, channel allocation, decision authority, trust/proof chains, commitment exposure, service friction, referral economics, attendance forecasting, organizational change, conditional retention, insufficient evidence, and NO_ACTION.

Fourteen cases specifically test conditional reasoning under unresolved facts. Twelve separate minimal-contrast pairs change one decision-relevant condition and require a different decision and next action.

## Result

- structural cases: 60/60 PASS = 100%
- distinct output mechanisms: 25
- semantic quality gate pass rate: 100%
- evidence grounding rate: 100%
- visible guidance alignment rate: 100%
- conditionalBusinessReasoningAccuracy: 14/14 = 100%
- minimal contrast: 12/12 PASS = 100%

The corpus is executable through `npm run test:business-reasoning-v2` and `npm run test:business-reasoning-contrast`.
