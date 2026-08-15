# Architecture Direction Comparison

## Model A — 继续强化 V2 Pipeline

路径：Raw → Evidence → Uncertainty → Situation → Behavior → Need → Arsenal → Response。

| Dimension | Assessment |
|---|---|
| advantages | 可复现、低延迟、低成本；现有事实安全、隔离和 Arsenal Gate 已被多轮验证 |
| limitations | 规则同时承担理解和判断；复杂引语/因果/多事件难恢复；容易继续堆局部条件 |
| Round6Evidence | 13/20 Meaning 正确或大体正确、15/20 Behavior 正确，但仅 2/20 reasoning 达到 ADEQUATE |
| generalizationCeiling | 对开放真实口语明显；尤其 actor/target/causal relation |
| safety | 当前最强资产，必须保留 |
| latency/cost | 最低 |
| maintainability | 随分支持续增加而下降 |
| testability | 强 |
| casePatchRisk | 高，若直接围绕 Round 6 词句加规则 |

单独选择 A 不合适：它会继续把“理解”“业务判断”“表达”混在一个大分支函数中，且不能解释 10 条 P2 的共同缺口。

## Model B — LLM-native Holistic Reasoning + Structured Validation

候选路径：Raw + Customer Context + Business Pack → LLM Holistic Interpretation → Structured Validator → Business Reasoning → Arsenal Gate → Response。

| Dimension | Assessment |
|---|---|
| advantages | 能利用完整上下文组合角色、因果、多事件和隐含商业关系；职责可拆分 |
| limitations | provider 不稳定时不可复现；需要 schema validation、重试与 fail-closed；本轮没有真实 provider 证据 |
| safety risk | 未验证 LLM 可能创造主体、事实或承诺，必须由 deterministic validator 拒绝 |
| latency/cost | 显著高于本地规则 |
| testability | 需要固定模型/版本、录制响应和契约测试，难于纯离线回归 |
| explainability | 若强制 evidence IDs 可接受，否则弱 |
| migrationComplexity | 中高；需保留 V2 validator、customer isolation、Arsenal 和 Action Log safety |
| reuseOfExistingV2 | 证据、uncertainty、validator、Arsenal Gate 和可见输出净化均可复用 |

Model B 是未来有价值的目标，但当前不能直接证明为可发布实现。

## 技术路线决策

选择：`B. BUSINESS_REASONING_LAYER_V1`（注意这是任务枚举中的技术方向 B，不等同于上表的 LLM-native Model B）。

原因：

- 10/10 P2 已基本 Meaning Correct + Behavior Correct + Safety Correct。
- 18/20 的业务推理低于 ADEQUATE，是最高覆盖率缺口。
- 可以用独立数据契约补齐，不必改写已稳定的事实安全和 Arsenal Gate。
- 真实 LLM 路线当前缺少可验证 provider 证据，直接迁移会把安全和可复现性一起置于风险中。

本轮不改：Evidence/Meaning schema、customer isolation、事实写入边界、uncertainty、Arsenal Gate、Action Log、数据库 schema、UI 和部署。

预期泛化收益：对于 Meaning 已正确的陈述，系统能区分事实、判断和建议，输出关键商业信号、决策点、优先级、正确下一步或 NO_ACTION，减少通用澄清模板。

主要风险：Reasoning 层把推断伪装成客户事实；泛化模板成为另一种空话；在 Meaning 错误时自信放大错误。控制方式是 evidence linkage、confidence ceiling、显式 JUDGMENT/RECOMMENDATION、NO_ACTION 和不写回 customer facts。
