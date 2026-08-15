# Deterministic vs LLM Reasoning Audit

## 结论

`PRIMARY_SYSTEM_BOTTLENECK=MIXED_BUT_REASONING_DOMINANT`。

Round 6 的 20 条中，Meaning 为 CORRECT/MOSTLY_CORRECT 的有 13 条；Behavior 正确 15 条；Business Reasoning 达到 ADEQUATE 只有 2 条，18 条低于 ADEQUATE。10 条 P2 全部已经基本听懂、行为安全且未制造事实，仍因业务判断、优先级或动作价值不足而不能 PASS。与此同时，8 条 P1 中有 7 条存在 Meaning/指代问题，说明 deterministic V2 仍有上游天花板，但不是本轮最高覆盖率的可修机制。

## 当前链路职责审计

| Stage | Current owner | Evidence | Finding |
|---|---|---|---|
| Raw utterance | deterministic input | 原文完整进入分析 | 无主动丢失 |
| Evidence extraction | DETERMINISTIC | proposition/meaning-unit/event regex 与规则 | 覆盖高，但 actor/target/causal composition 易过早收窄 |
| Uncertainty preservation | DETERMINISTIC | modality、confidence、factStatus | 安全贡献明确；Round 6 仍有 4/20 不准确 |
| Situation model | DETERMINISTIC | `MeaningAnalysis` | 第一次 attribution/event 错误后下游几乎无法恢复 |
| Behavior selection | DETERMINISTIC | `recommendedBehavior` + signal branches | 15/20 正确，整体不是首要瓶颈 |
| Need decision | DETERMINISTIC | actionable/clarify/none | 大体安全；复杂证据链请求可被误判为纯陈述 |
| Business reasoning | DETERMINISTIC, implicit | `meaningDrivenGuidance` 的离散分支 | 没有独立契约；大量输出退化为“保留并结构化” |
| Arsenal gate | DETERMINISTIC | eligibility + relevance score | Round 6 4/4，100% precision，必须保留 |
| Response | DETERMINISTIC template | guidance 拼接 | 当前没有真实 LLM 在整体理解或推理；模板只能放大上游质量 |
| Dify path | optional adapter / disabled in frozen run | local analysis fallback | 本轮无法证明 LLM-native 路线的真实收益与安全性 |

## 十项审计结果

1. 上游字段会过早收窄语义空间：是。复杂角色、引语、并列来源和因果链被压成 subject 标签。
2. 完整语境在结构化中会丢失：部分。原文仍在，但下游只消费窄结构，无法利用关系。
3. 首次分类错后下游能否恢复：基本不能。
4. 是否规则在“理解”、LLM 只在“写作”：冻结运行中更严格——规则同时承担理解、判断和写作，外部 LLM 未实际参与。
5. Business Pack 是否过度补全：未见直接补全；历史 customer context 会出现在状态栏，但未写入本轮事实。
6. Customer Context 是否创造不存在的信息：Round 6 没有写入客户事实；响应中 3 条未标记推断主要来自信号误判，而非持久化客户上下文。
7. fail-closed 是否侵入业务判断：是。安全边界正确，但“未知就澄清”被过度复用，挤压了已知事实可支持的业务动作。
8. 是否过度保守：10 条 P2 的共同模式是保真但低价值。
9. Need Decision 是否受前置结构错误约束：是，R6-11 最典型。
10. 是否存在 LLM 已整体听懂但 pipeline 切碎：当前没有真实 LLM 证据，不能声称存在；只能说现有 deterministic pipeline 确实切碎了多事件关系。

## 边界

本审计不支持立刻把 Meaning 全部迁移给 LLM。原因不是 V3 没价值，而是当前 frozen run 没有一个可复现实验能证明 provider 可用、结构化验证充分、延迟/成本可接受。最小可验证路线应先补独立 Business Reasoning Contract，并继续把 V2 作为事实/不确定性/隔离验证层。
