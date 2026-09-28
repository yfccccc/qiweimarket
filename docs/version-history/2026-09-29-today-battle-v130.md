# MarketClaw 今日作战 v1.3.0

## Metadata

- Version ID: `TODAY_BATTLE_V130`
- Date: `2026-09-29`
- Status: `LOCAL_EQUIVALENT_PASS_RELEASE_PENDING`
- Baseline: `v1.2.9` / `df3b209b64fb6f69bdab6d9108995f0a3a0f3ca9`
- Target: `v1.3.0`
- Author: `Codex`

## Objective

只解决“今天先干哪个客户”：销售打开现有工作台后，直接看到 5—10 位最值得行动的可访问客户、明确优先档、可验证原因、当前问题、风险/机会、今天动作和既有客户闭环入口。空闲日显示“今天暂无必须处理的客户”并最多给出 3 位“建议关注”。

非目标保持冻结：不新增任务表、评分体系、KPI、CRM、工作流、企微改造、权限模型、客户字段、AI 批量扫描或自动执行。

## CHANGE_SCOPE

- `lib/today-battle.ts`：新增租户过滤、最多 100 位候选、每客户只随查询读取最新一条 BattleRecord 与建议状态的确定性排序；返回 5—10 位今日客户或最多 3 位建议关注，AI 调用固定为 0。
- `app/api/sales/today-battle/route.ts`：新增从服务端会话派生企业身份的 no-store 只读接口；不接受客户端企业 ID。
- `components/today-battle-board.tsx`、现有工作台及样式：在第一屏呈现三档优先级、短理由、动作和客户入口；支持显式刷新及窗口重新聚焦后刷新。
- `lib/battle-store.ts`：只在无客户上下文的根工作台把既有 BattleRecord 正文读取限制为最近 20 条；进入具体客户时保持原行为。
- `scripts/today-battle-acceptance.js`、`package.json`、CI/Release Gate：覆盖 A—H、空态、最新建议、刷新重排、租户过滤、无 N+1 和零 AI 批扫。
- 附带重构：无。
- 数据库、权限、企微、客户写入、建议生成、采用/执行事务、武器库及其他站点：未修改。

## DATABASE_CHANGE

- ADD / MODIFY / DELETE: none。
- Migration: not required；生产保持既有 23/23，不重复执行。
- 用户数据：今日作战查询只读；所有写入继续走 v1.2.9 的人工采用与执行事务。
- 回滚：应用切回 v1.2.9，无 schema 或数据恢复动作。

## Verification

- `npm run test:today-battle`: PASS；场景 A—H、5—10/空态最多 3、排序、解释、建议复用、完成后重排、租户边界、限量查询、AI 调用 0。
- `npm run test:customer-advice-cycle`: PASS。
- `npm run test:customer-ai-advice`: PASS；故障规则回退与每轮最多一次调用保持不变。
- `npm run test:weapon-scenario:recommendation`: PASS；20 武器、8 场景、3—5 推荐、AI 调用 0。
- `npm run test:customer-operations`: PASS；BattleRecord 与 SalesFollowupDraft 边界不变。
- `npx tsc --noEmit`、scope guard、diff whitespace: PASS。
- `npx next build --webpack`: PASS；包含 `/api/sales/today-battle` 动态路由。
- 旧 `test:workbench-context` 需要未启动的本地 PostgreSQL，因本轮禁止恢复本机环境未重复运行；其上下文实现未改变，生产候选将通过真实登录、客户入口和跨租户回归验证。

## Current Conclusion

v1.3.0 的本地静态、规则和基线契约通过，零 migration、零批量 AI。待完成私有仓库 PR、候选部署、生产验收与记录更新后才能标记正式完成。

## Known Risks and Rollback Conditions

- 候选必须验证真实生产数据上的今日清单、最新状态刷新和 v1.2.9 完整闭环。
- 若应用、登录、工作台、客户闭环或租户隔离失败，恢复 v1.2.9 活动 upstream；单次 Runner transport、夹具或 cleanup 故障不构成产品回滚条件。
- GitHub Actions 可能继续受账户额度外部阻断；若 steps 仍未启动，记录为 `BLOCKED_EXTERNAL` 并沿用已授权本地等价门禁。

## Related Versions

- `CUSTOMER_ADVICE_ACTION_CYCLE_V129`
  - 关系：直接生产基线与执行入口。
  - 原因：今日作战只读取其最新建议状态和客户更新结果，采用/执行/记录事务完全复用。
- `CUSTOMER_AI_ACTIVE_ADVICE_V128`
  - 关系：单客户 AI 调用边界。
  - 原因：工作台禁止调用 Provider；只有销售进入具体客户后沿用原有一次性建议机制。
- `WEAPON_LIBRARY_SCENARIO_V127`
  - 关系：规则可解释与武器入口基线。
  - 原因：延续短理由和既有武器，不新建推荐系统。
- `CUSTOMER_OPERATIONS_MINIMAL_LOOP_V125`
  - 关系：客户与 BattleRecord 写入权威。
  - 原因：完成动作后的排序变化仅来自原事务更新的 nextAction、nextFollowUpAt、lastFollowUpAt 与 BattleRecord。
- `UI_PRODUCTIZATION_ROUND1_V126`
  - 关系：现有工作台视觉和信息架构。
  - 原因：只替换第一屏经营重点为任务式今日作战，不重做页面。
- `ENTERPRISE_AI_OPERATIONS_V1`
  - 关系：真实 AI 用量权威。
  - 原因：生产验收必须确认打开/刷新工作台不增加 AiUsageEvent。

## Historical Records Actually Read

- Recent: `CUSTOMER_ADVICE_ACTION_CYCLE_V129`、`CUSTOMER_AI_ACTIVE_ADVICE_V128`、`WEAPON_LIBRARY_SCENARIO_V127`。
- Relevant: `CUSTOMER_OPERATIONS_MINIMAL_LOOP_V125`、`UI_PRODUCTIZATION_ROUND1_V126`、`ENTERPRISE_AI_OPERATIONS_V1`。

## Historical Context Impact

- v1.2.9 决定建议状态继续复用 `pending / confirmed`，今日作战只映射为已采用/已完成，不新增状态或表。
- v1.2.8 决定 AI 只在具体客户新上下文触发；今日排序完全规则化。
- v1.2.7 与 v1.2.6 决定继续使用短解释、当前 UI token 与既有客户入口。
- v1.2.5 决定 BattleRecord 是正式记录，完成后刷新只读取事务结果，不创建平行任务。
- AI 运营记录决定以生产用量账本前后差异证明 `AI_BATCH_SCAN=NO`。

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
