# Business Reasoning Layer V1 Architecture

## 目标

在 `MeaningAnalysis` 与最终 guidance 之间建立独立、可测试的业务判断层。它不重新解释客户原话，不修改客户事实，不决定 Arsenal，也不发送或保存动作。

```ts
type BusinessReasoningResult = {
  situationSummary: string;
  keySignal: string;
  businessImplication: string;
  risk: string;
  opportunity: string;
  decisionPoint: string;
  priority: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  nextBestAction: string;
  alternativeAction: string;
  noActionReason: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  statements: Array<{
    kind: "FACT" | "JUDGMENT" | "RECOMMENDATION";
    text: string;
    evidenceIds: string[];
  }>;
};
```

## 输入与不变量

输入仅使用已存在的 `MeaningAnalysis`、`SalesSignals` 和当前 guidance。原文只用于呈现已抽取的 evidence span，不参与 Round 6 特定字符串匹配。

不变量：

- FACT 必须绑定 evidence IDs，且只能复述显式内容。
- JUDGMENT 必须标记为销售判断，不能进入 `customerSandboxSignals.customerFacts`。
- RECOMMENDATION 是待执行建议，不得表述成已执行动作。
- confidence 不得高于上游 Meaning 的最低关键置信度。
- attribution/target 为 UNKNOWN 时，不得补人物或对象。
- NeedDecision=NONE 时允许 NO_ACTION；不为“显得主动”强造跟进。
- approved source 缺失、企业承诺、价格/质保等仍由既有 fail-closed 路径处理。

## 通用决策机制

1. 先判断语句是否提供可用的事实/实践/判断/要求，而非按行业关键词选模板。
2. 从 proposition/event/meaning-unit 的结构组合信号：条件、比较、时序、数量、主体确定性、多事件和 implication。
3. 根据业务状态选择一个优先决策点：明确请求 > 当前阻塞 > 风险/约束 > 决策信号 > 经营判断 > 记录/NO_ACTION。
4. 下一步必须直接减少该决策点的不确定性或推动已明确目标；否则退回 NO_ACTION/最小澄清。
5. 最终 response 只消费 `keySignal`、`businessImplication` 与 `nextBestAction`，并保留既有安全边界。

## Implementation Boundary

本轮只新增纯函数 reasoning layer、类型、可见 AdvisorAnalysis 字段和通用 guidance 接线。不改 Meaning 抽取，不新增 regex，不改 grader，不新增数据库字段，不改 Arsenal 算法。

## Anti-case-patch Boundary

产品代码禁止 Round 6 Case ID、姓名、独有材料、完整原句、特殊数字及长片段。结构规则必须能解释完全未见但同结构的语句，例如“渠道很多但成交少”“历史承诺与当前状态分离”“多事件陈述中存在一个阻塞点”。
