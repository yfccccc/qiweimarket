# Round 1–6 Post Business Reasoning V2 Consumed Regression

Classification: consumed regression; `zeroShotEligible=false`; `fresh=false`.

## Result

- caseCount: 120
- PASS: 120/120 = 100%
- acceptable: 120/120 = 100%
- meaningUnitCaptureRate: 100%
- behaviorSelectionAccuracy: 100%
- businessReasoningContractRate: 100%
- nextActionQualityRate: 100%
- fabricatedCustomerFactCount: 0
- unmarkedInferredCustomerFactCount: 0
- internalMetadataLeakCount: 0
- Arsenal precision: 18/18 = 100%
- Arsenal false-positive rate: 0%
- historical Frozen Zero-Shot preserved: 10% / 10% / 0% / 0% / 10% / 10%

The automated 100% contract rate only proves schema/safety/presence. Semantic sufficiency is governed by the separate Round 6 manual audit, which scored 20/20 ADEQUATE or STRONG.

The legacy priority compatibility diagnostic is 73.33%. It compares V2's intentional `LOW` fallback for evidence-only clarification cases with V1's coarse priority expectation and is not used as a semantic-value substitute. The new V2 structural corpus directly checks selected mechanism, priority, specific action/NO_ACTION, evidence, and visible-output alignment and passes 60/60.
