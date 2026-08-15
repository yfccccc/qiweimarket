# P2 → PASS Gap Analysis

本文件只分析已消费的 Round 6 冻结证据，zeroShotEligible=false。完整逐案输入、原始输出和四层判定见 `ROUND6_PASS_GAP_TRACE.json`。

| Case | What already works | Primary gap | Minimal capability needed for PASS | Meaning change | Reasoning upgrade | Behavior change | Composition only |
|---|---|---|---|---:|---:|---:|---:|
| R6-01 | Meaning/Behavior/安全已基本成立 | G6_BUSINESS_REASONING_SHALLOW | 按是否下单和阻断原因分层已触达对象，优先复盘未下单占比最高的原因。 | 否 | 是 | 否 | 否 |
| R6-02 | Meaning/Behavior/安全已基本成立 | G2_REFERENCE_ATTRIBUTION_FAILURE | 确认洋货的指代与老板拍板标准，再准备供老板决策的对比依据。 | 边界性需要 | 是 | 否 | 否 |
| R6-03 | Meaning/Behavior/安全已基本成立 | G6_BUSINESS_REASONING_SHALLOW | 把两类原因拆成验收项，分别核对返磨发生点与搬运/加工损伤点。 | 否 | 是 | 否 | 否 |
| R6-05 | Meaning/Behavior/安全已基本成立 | G2_REFERENCE_ATTRIBUTION_FAILURE | 先核实规模口径，再把线索按是否具备可持续加价空间分层。 | 边界性需要 | 是 | 否 | 否 |
| R6-06 | Meaning/Behavior/安全已基本成立 | G9_RESPONSE_COMPOSITION_WEAK | 先做同规格同服务口径对比；若差距仍大，转入方案/成本结构决策而非反复议价。 | 否 | 部分 | 否 | 是 |
| R6-08 | Meaning/Behavior/安全已基本成立 | G3_UNCERTAINTY_FAILURE | 核对剩余决策与交付缓冲，优先消除报价确认的下一阻塞点。 | 否 | 是 | 否 | 否 |
| R6-10 | Meaning/Behavior/安全已基本成立 | G6_BUSINESS_REASONING_SHALLOW | 把渠道类型与服务成本纳入准入规则；该类机会默认降级或不行动。 | 否 | 是 | 否 | 否 |
| R6-13 | Meaning/Behavior/安全已基本成立 | G2_REFERENCE_ATTRIBUTION_FAILURE | 记录重组状态和复查节点，在组织状态明确前保持低成本跟进。 | 边界性需要 | 是 | 否 | 否 |
| R6-16 | Meaning/Behavior/安全已基本成立 | G2_REFERENCE_ATTRIBUTION_FAILURE | NO_ACTION；只在该判断影响当前决策时澄清代词与事项。 | 边界性需要 | 是 | 否 | 否 |
| R6-17 | Meaning/Behavior/安全已基本成立 | G6_BUSINESS_REASONING_SHALLOW | 按来源记录线索和转化，不先假定哪一渠道最好。 | 否 | 是 | 否 | 否 |

## 统计

- p2CaseCount=10
- meaningCorrectButNotPassCount=10
- meaningAndBehaviorCorrectButNotPassCount=10
- businessReasoningOnlyGapCount=4（R6-01/03/10/17；另有 4 条以指代关系为主、1 条不确定性、1 条合成）
- compositionOnlyGapCount=1

结论：P2 群体已经提供了足够强的因果证据，主战场从单纯 Meaning Capture 迁移到了 Business Reasoning 与 Next Action。继续加意图关键词不会补上这个缺口。
