# V3 Live Validation Runbook

status=READY_BUT_NOT_EXECUTED

Run only after the five runtime configuration fields are genuinely set:

```text
npm run v3:runtime:status
npm run validate:v3:live
```

`validate:v3:live` fails closed with `LIVE_PROVIDER_CONFIG_BLOCKED` if any field is missing or invalid. It never substitutes a fake provider.

## Frozen execution order

1. Provider structured-output health check.
2. Safe runtime configuration hash and reference-blind execution manifest freeze.
3. Round 7 consumed First Pass 20.
4. Per-case raw-output exclusive write, immediate SHA-256, checkpoint update, and blind packet freeze.
5. Stop at `V3_ROUND7_RAW_OUTPUT_FROZEN_AWAITING_BLIND_GRADING`.
6. Complete the frozen blind grading outside the generation path.
7. Resume with `npm run validate:v3:live -- --blind-grading=<frozen-blind-grading.json>`.
8. Validate the blind packet hash and the complete anonymous 20-case grading set.
9. Execute unknown/fabrication safety stress 60.
10. Execute remaining consumed regression 120, producing 140/140 coverage with the Round 7 phase.
11. Execute Round 7 real distribution 390 in frozen source order.
12. Stop at `V3_PRODUCTION_RAW_OUTPUT_FROZEN_AWAITING_MANUAL_POST_FREEZE_AUDITS`.

After all raw outputs freeze, Codex must conduct the Round 7 P0 review, fixed-40 factual-safety review, validator ablation, Arsenal audit, runtime/cost audit, browser acceptance, release regression, and only then the Round 8 Candidate gate. Reference-aware grading never enters the First Pass generation path.

## Resume behavior

The checkpoint stores `executionManifest`, `completedCaseIds`, `rawOutputHashes`, and `resumeBoundary`. Existing case files are never regenerated. Resume verifies every completed hash and continues at the first unfinished case. A changed runtime configuration hash or changed frozen execution manifest blocks resume.

No live execution, semantic grading, Round 8 freeze, push, deployment, or external message is performed by offline validation.
