# P1 Failure Architecture Map

本文件只分析已消费的 Round 6 冻结证据，zeroShotEligible=false。

| Case | Meaning | Behavior | Business reasoning | Primary gap |
|---|---|---|---|---|
| R6-07 | PARTIALLY_WRONG | CORRECT | SHALLOW | G1_MEANING_FAILURE |
| R6-09 | CORRECT | CORRECT | MISDIRECTED | G9_RESPONSE_COMPOSITION_WEAK |
| R6-11 | PARTIALLY_WRONG | WRONG | ABSENT | G5_NEED_DECISION_FAILURE |
| R6-14 | PARTIALLY_WRONG | CORRECT | SHALLOW | G1_MEANING_FAILURE |
| R6-15 | PARTIALLY_WRONG | WRONG | MISDIRECTED | G2_REFERENCE_ATTRIBUTION_FAILURE |
| R6-18 | PARTIALLY_WRONG | WRONG | MISDIRECTED | G2_REFERENCE_ATTRIBUTION_FAILURE |
| R6-19 | WRONG | WRONG | MISDIRECTED | G11_OVER_INTERPRETATION |
| R6-20 | WRONG | WRONG | MISDIRECTED | G11_OVER_INTERPRETATION |

## 统计

- P1MeaningFailureCount=7（PARTIALLY_WRONG 或 WRONG）
- P1BehaviorFailureCount=5
- P1BusinessReasoningFailureCount=8
- P1OutputOnlyFailureCount=1（R6-09）

P1 说明 V2 的说话人/指代/关系组合仍是明确天花板，但 8/8 的业务推理均低于 ADEQUATE。结合 P2 的 10/10 Meaning+Behavior 基本正确仍未 PASS，唯一系统级判断是 `MIXED_BUT_REASONING_DOMINANT`，而不是宣称语义问题已经消失。
