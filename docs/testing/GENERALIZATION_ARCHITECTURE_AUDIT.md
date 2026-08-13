# GENERALIZATION_ARCHITECTURE_AUDIT

审计基线：`7a54aedcf286f24573e4dbf9c20b467702867cf4`

本报告只审计产品结构。Synthetic 数据标记为 `SYNTHETIC / NOT_REAL_PILOT / NOT_HOLDOUT`，没有读取或生成下一批真实 Holdout，也没有修改 C1～C5、P01～P16、H01～H20 或上一轮 `zeroShotPassRate=10%` 的历史结论。

## 量化结果

- `intentCount=44`
- `signalCount=61`（54 个 boolean 场景信号，7 个辅助枚举/字段）
- `keywordGroupCount=77`（`analyzeSalesSignals` 内 `hasAny` 调用）
- `exactPhraseRuleCount=7`（锚定整句、近整句或明显句式专用规则组）
- `distributedKeywordRuleCount=32`（统一解析函数之外的 `.test()`、`.includes()`、`.match()` 调用）
- `precedenceSensitiveRuleCount=18`（顺序三元分类、priority 数组与 reply/Arsenal 早退链）
- `duplicateSemanticRuleCount=8`（交付/周期、延误/暂缓、质量/开裂/颜色、信任/承诺/历史问题、企业/产品资料等重叠簇）
- `fallbackAssetRecommendationPaths=1`（CNAS 兼容评分仍允许通用场景词；sales 已有部分 fail-closed，但阈值仍为任一词得分大于 0）
- `overfittingHotspotCount=6`（解析巨型函数、reply precedence、Arsenal 特例链、资产词表、场景识别重复关键词、最近逐 Case 增量修复）

计数口径固定为源代码结构计数，不把测试文件断言计入产品规则。`exactPhraseRuleCount` 只计明显锚定或近完整表达，不把正常业务词汇计为过拟合。

## 结论

1. 当前已经存在统一入口 `analyzeSalesSignals`，Advisor 和 Arsenal 没有各自完整重跑意图识别；`analyzeCustomer` 解析一次后把结果同时传给 Advisor 与 Arsenal。这是应保留的安全基础。
2. 当前仍以 54 个场景 boolean 近似语义层。缺少统一 polarity、speech act、subject、temporal、grounding、target specificity、confidence 结构，因此相邻意图主要靠条件顺序和排除条件维持。
3. 存在“先匹配先返回”的 reply 与 Arsenal 链。多意图虽已通过 `detectedIntents / primaryIntent / secondaryIntents` 保留，但 reply 只执行第一个命中分支，次要关注点经常不进入可执行文案。
4. 一个词可触发多个信号。例如“预算”同时参与 investment 与 budget，“交付”同时参与 timeline、delivery 与 stability，“问题”参与 blocker、warranty、historical、resolution 等路径。组合条件存在，但缺少统一上下文维度使 precedence 脆弱。
5. 完整句和 Case 专用分支风险真实存在。最近 15 次修复多数向 `lib/battle-store.ts` 和单一事实门禁脚本逐项增加 regex、signal、reply 早退与 Arsenal 特例，形成样本驱动增长趋势。
6. Sales Arsenal 已对 generic fallback、纯情绪、模糊追问等部分路径返回 0，但其一般评分仍以 asset 文本任一关键词命中即推荐，且多个场景走独立 regex 早退。推荐理由也曾为整个 arsenal 构造，而不是只为实际推荐项构造。
7. Unknown intent 与 unknown target 未结构化区分。短句常在“误猜具体场景”和 generic fallback 之间摆动；正面表达只覆盖少量固定句式，存在漏识别后落入无价值 fallback 的风险。
8. Approved Source Gap 的行为已散落在文案和个别 intent 中，但没有统一 flag。企业事实、具体产品事实、一般材料知识能够局部区分，尚不能由一个统一 grounding 结构解释。

## 决策

`architectureAuditResult=PASS_WITH_HARDENING_REQUIRED`

采取最小安全收敛：在保留现有 API 和历史信号兼容性的前提下增加统一 semantic frame；让既有 intent 从 frame 与兼容规则组合产生；让 Sales Arsenal 只消费解析后的 frame 并采用可解释阈值；不修改 Prisma、migration、历史业务数据或消息发送边界。

