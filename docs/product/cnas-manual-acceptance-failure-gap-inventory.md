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

## 2026-08-10 continuous product audit backlog

本节是当前候选版本的后续开发入口，不重写上方历史 `gapCount=44` 基线。假设：`lead-002` 只用于同包 Customer Context 对照；历史 BattleRecord 不自动修订；三档口径、字段取舍和视觉层级仍由人工验收决定。

### P0

当前自动审计后 `remainingP0=none`。本轮已在候选工作树中阻断 analysis/draft/save stale response、显式无效 BusinessPack fallback、草稿跨包上下文、资料自动记为已使用，以及 Action Log 把 AI 状态冒充真实结果的问题。

### P1

| module | problem | evidence | risk | recommended fix | likely files | human decision required | scope |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Advisor intent | 价格、自备料、品质稳定性没有进入当前结构化 intent 体系 | A 固定话术仅命中 `timeline_question`；B 品质话术 `detectedIntents=[]` | 判断和回复偏离真实销售问题 | 先确认第一商业版销售词表，再补 price/self-supply/quality/delivery signals 与场景回归 | `lib/battle-store.ts`, `scripts/cnas-real-sales-issues-acceptance.js` | yes | M |
| Advisor reply modes | 标准和详细远超人工预期；详细把内部分析和可发送回复混成一个 textarea | A 三档 61/221/494 字；B 99/210/478 字；详细固定 6 段/约13句 | 普通销售难以直接使用，客户回复过长 | 简短25–60字；标准60–120字；详细改为“深分析 + 仍受控的客户回复”而非无限加长 | `lib/battle-store.ts`, `components/battle-console.tsx` | yes | M |
| Customer Sandbox | 有 `lastCommunication` 的 B 仍显示“最近沟通：暂无记录”，且下一步缺负责人/时间 | B 无 BattleRecord、`lastCommunication` 有值、`nextFollowUpAt` 为空 | 销售误以为没有沟通，无法明确谁在何时推进 | 决定“最近客户反馈/负责人/下次联系时间”的展示优先级后补入概况与下一步 | `components/battle-console.tsx` | yes | M |
| Arsenal relevance | 快捷词和场景与当前 corpus 不匹配 | “案例”“补单”均 0；11项中品质证明7、价格解释2、交付保障1、异议处理1，另外4类为空 | 30秒内找不到武器；空快捷入口损害信任 | 决定保留的客户问题与场景；按真实资产 metadata 建分类/同义词，空入口不默认展示 | `components/battle-console.tsx`, `lib/cnas/cnas-business-assets.js` | yes | M |
| Arsenal / fixture boundary | CNAS pack 当前本地库包含 canonical 8项和3项 historical generic assets | `mat-001..008` + `arsenal-conditions/process/risk` 共11项；B 推荐会混入 CNAS/通用资料 | 推荐语义混杂，人工难判断是否串包 | 人工确认3项是共享资产、应迁包还是仅本地历史数据；之后用显式数据维护处理 | `prisma/seed.js`, `lib/cnas/cnas-business-assets.js`, local DB maintenance | yes | M |
| Action Log historical quality | 既有 lead-001 记录已关联全部11项资料 | 最新记录显示11个 `arsenalIds`；未来自动关联已在代码层阻断 | 历史“资料使用”可信度不足 | 保留历史不改；人工决定是否做一次有审计记录的数据纠正或仅标注历史来源 | data review; no automatic file change | yes | M |
| Error handling | 产品 fetch 没有统一超时/非JSON响应规范 | analyze/state/draft/record 依赖原生 fetch；请求悬挂时可长期 busy | AI/API异常时无法有限时间恢复 | 确定产品超时阈值和重试口径后，引入小型 abort/parse helper 与错误态回归 | `components/battle-console.tsx` | yes | S |
| WeCom active context | externalUserId/chatId 已识别，但当前 route 没有映射到客户 | adapter 请求只带 externalUserId/chatId；route 仅在显式 customerId 时查客户 | 真企业微信会话无法自动识别当前客户 | 确认企业微信客户映射数据来源后实现只读映射，保持无自动发送 | `components/wecom-channel-adapter.tsx`, `app/api/channel/wecom-context/route.ts` | yes | M |

### P2

| module | problem | evidence | risk | recommended fix | likely files | human decision required | scope |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Customer Sandbox | 状态、意向、coreNeed、obstacle、risk 部分重复 | 同屏多处重复“品质稳定/供应商失败” | 信息主次不清 | 人工确认保留字段后合并卡片，不改底层 schema | `components/battle-console.tsx` | yes | S |
| Action Log | 当前待办可能同时出现 nextAction 与“日期 + 同一 nextAction”；无 overdue 语义 | `actionLogTodos` 只按完整字符串去重；历史有 8/5 follow-up | 第二天扫描效率下降 | 先定义“未完成”依据；没有状态字段前不要把历史日期全部标 overdue | `components/battle-console.tsx` | yes | S |
| Arsenal cards | 11张卡均展示场景、使用时机、解决问题、3关键词、2按钮和历史标记 | 480px 长列表信息密度高 | 扫描速度慢 | 人工决定卡片首屏核心字段，详情继续折叠 | `components/battle-console.tsx`, `app/globals.css` | yes | S |
| Performance | 每个模块加载整个 BusinessPack 的全部 records；模块链接为完整页面导航 | `getBattleState()` 查询 pack 全 records；四页各调用一次 | 数据增大后页面载荷上升 | 首版先监控；达到真实量级后按 current customer/分页裁剪 | `lib/battle-store.ts`, module pages | no | M |
| Test maintenance | local-loop/product-parity 仍有历史字符串/结构断言 | 快速 gate 依赖源码 marker，浏览器才验证真实行为 | 结构重构易误报 | 保留为 diagnostic，新增行为只进 browser/context gate，逐步局部化定位 | `scripts/local-loop-acceptance.js`, `scripts/product-parity-acceptance.js` | no | S |

### P3

| module | problem | evidence | risk | recommended fix | likely files | human decision required | scope |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Advanced AI | Dify、向量检索、高级知识库仍冻结 | `DIFY_ADAPTER_ENABLED=false` | 当前无阻断 | 等核心闭环人工通过后再立项 | future | yes | L |
| Automation | 自动发送、复杂工作流、复杂 CRM 不在第一版 | charter 明确冻结，现有 `automaticSendEnabled=false` | 扩域会破坏安全边界 | 保持冻结 | future | yes | L |
