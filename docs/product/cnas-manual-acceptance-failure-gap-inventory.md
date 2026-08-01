# CNAS 人工验收失败后的产品差距清单

基线状态：`d06bf6c226cc3ce43f7a4b0b4fe13565a1ad52ca` 只能作为技术检查点。用户人工体验结论优先，当前状态降级为：

```text
technicalCheckpointPassed=true
automatedAcceptancePassed=true
manualProductAcceptancePassed=false
productParityAccepted=false
bestProductStateReached=false
engineeringAcceptance=L1_PASS
functionalPresence=L2_PARTIAL_PASS
productParity=L3_FAIL
manualAcceptance=L4_FAIL
```

金标准参考：

```text
goldenBaselinePath=C:\Users\Administrator\Documents\Codex\2026-08-01\cnas-candidate-a0e36140
goldenBaselineCommit=a0e36140b8ec9cd2f26ae3d1e989dd9b9c1ebae4
goldenBaselineRouteVersion=v0111
goldenReferenceComponent=app\wecom-sidebar\cnas-sales-assistant.tsx
```

本轮差距判断不再把页面 200、按钮存在、字段存在视为产品等价。每项按以下维度复核：`featureExists`、`featureUsable`、`featureComplete`、`informationVisible`、`interactionEfficient`、`visualQualityComparable`、`wecomUsable`、`desktopUsable`、`oldVersionBetter`、`requiredChange`。

| 模块 | 当前差距结论 | 风险等级 | requiredChange |
| --- | --- | --- | --- |
| 顶部产品与客户身份区 | 当前通用头部弱化了客户身份，旧版客户始终可见更强 | critical | 恢复客户固定身份区 |
| 企业微信环境状态 | 有演示模式但不够靠前 | high | 侧边栏顶部直接显示环境状态 |
| 当前客户识别 | 存在但不够醒目 | critical | 置顶固定当前客户 |
| 客户切换 | 存在 | medium | 保持在窄屏顶部 |
| 客户基础资料 | 信息量不足 | high | 增加企业、联系人、机会 |
| 客户阶段 | 存在但缺少解释 | high | 显示阶段和核心关注点 |
| 客户核心关注点 | 存在但被压缩 | high | 提升为固定上下文 |
| 历史沟通摘要 | 存在 | medium | 放入问题输入前 |
| 当前问题输入 | 存在 | high | 与上下文连续显示 |
| 参谋分析层级 | 当前过浅 | critical | 拆成状态、意图、顾虑、策略、风险、下一步 |
| 客户真实意图判断 | 存在但浅 | critical | 单独展示真实关注点 |
| 风险判断 | 存在但不完整 | critical | 明确禁止动作和发送边界 |
| 沟通策略 | 存在但模板化 | high | 从客户阻碍与阶段推导 |
| 下一步行动 | 存在 | high | 与跟进区联动 |
| 简短回复 | 存在 | high | 明确即时回复定位 |
| 标准回复 | 存在 | high | 默认推荐并可编辑 |
| 详细回复 | 存在 | high | 恢复复杂解释定位 |
| 回复切换 | 存在但编辑态风险 | critical | 切换时保留人工编辑 |
| 回复编辑 | 存在 | high | 保持主流程核心位置 |
| 回复重新生成 | 依赖重新分析 | medium | 保持显式重新生成入口 |
| 一键复制 | 存在 | high | 标注人工发送边界 |
| 企业微信草稿承接 | 存在但弱 | critical | 明确 `automaticSendEnabled=false` |
| 人工发送边界 | 存在 | critical | 多处可见 |
| 资料推荐 | 当前像列表 | critical | 每卡显示类型、原因、匹配点、话术、记录入口 |
| 资料筛选 | 暂未完全恢复 | medium | 后续可补，不阻断本轮深度恢复 |
| 资料卡片信息 | 不足 | high | 增加匹配标签与客户匹配点 |
| 资料预览 | 当前以话术预览替代 | medium | 后续可接入独立预览页 |
| 资料发送记录 | 不完整 | high | 通过选中资料写入作战记录 |
| 跟进建议 | 存在但浅 | critical | 显示动作、目标、风险、时间、状态 |
| 跟进时间 | 存在 | high | 可编辑并保存 |
| 跟进状态 | 不足 | high | 新增本次状态 |
| 作战记录 | 存在 | high | 记录回复、资料、下一步 |
| 历史作战记录 | 存在 | high | 当前客户过滤展示 |
| 客户沙盘 | 存在但被拆弱 | high | 并入上下文与跟进区 |
| 加载状态 | 存在 | medium | 保持明确提示 |
| 空状态 | 存在 | medium | 保持本地数据缺失提示 |
| 错误状态 | 存在 | medium | 保持接口错误提示 |
| 保存状态 | 存在 | high | 保存后同步记录与跟进 |
| 企业微信窄屏布局 | 当前仍像缩小桌面 | critical | 以 480px 单列为第一布局 |
| Web桌面布局 | 存在但需复用同一逻辑 | high | 同核心，两列密集布局 |
| 页面视觉层级 | 当前偏通用 | high | 恢复编号区块和高密度卡片 |
| 操作步骤 | 当前略散 | critical | 输入、分析、回复、资料、跟进、记录连续 |
| 滚动距离 | 窄屏过长风险 | high | 当前客户和关键按钮 sticky |
| 实际销售工作效率 | 未达用户认可 | critical | 等待人工重新体验确认 |

汇总：

```text
productGapInventoryComplete=true
gapCount=44
criticalGapCount=10
highGapCount=25
mediumGapCount=9
previousAutomatedPassDowngraded=true
manualAcceptancePassed=false
productParityAccepted=false
bestProductStateReached=false
```

本轮恢复原则：保留 PostgreSQL、BusinessPack、`enterpriseId/businessPackId/customerId` 隔离和当前 API；替换退步 UI 壳；恢复原 CNAS 信息架构；优先保证企业微信 480px 作战台；最终只能进入人工复验，不得声明产品等价完成。
