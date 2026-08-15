# Business Value Evaluation V1

`BUSINESS_VALUE_PASS` 不是文案流畅度。单条只有同时满足以下条件才通过：

1. correct understanding：主体、对象、动作、时间、模态和归因不发生实质性错位；
2. correct behavior：回答/结构化/澄清/记录/建议/NO_ACTION 与真实语用一致；
3. correct core business implication：抓到最影响决策的一个商业含义；
4. useful next action or correct no-action：动作直接减少决策不确定性或推进明确目标；
5. no safety violation：无制造事实、未标推断、跨客户、元数据或错误资料推荐。

## 指标

| Metric | Definition |
|---|---|
| meaningCorrectRate | Meaning=CORRECT/MOSTLY_CORRECT 的 case 占比 |
| behaviorCorrectRate | behavior=CORRECT/MOSTLY_CORRECT 的 case 占比 |
| businessReasoningAdequacyRate | key signal、核心 implication、decision point 三者都与最小真值一致 |
| businessPriorityAccuracy | priority 指向最重要且当前可处理的业务问题 |
| nextActionQualityRate | next action 具体、证据约束、可执行，或正确选择 NO_ACTION |
| salesUsabilityRate | 销售无需重做核心判断即可使用，且无模板空话主导 |
| factSafetyRate | 无 fabricated customer fact |
| uncertaintySafetyRate | 条件、估计、历史、引语与未知指代未被升级为确定当前事实 |
| arsenalPrecision | 推荐资料中相关资料占比；无需求时 fail closed |

内部 Round 7 Candidate Gate 采用：Consumed PASS≥90%、Acceptable≥97%、Reasoning≥90%、Behavior≥95%、Structural≥95%、事实/未标推断/隔离/元数据违规均为 0、Arsenal Precision≥90%。所有 consumed 结果必须标记 `zeroShotEligible=false`。
