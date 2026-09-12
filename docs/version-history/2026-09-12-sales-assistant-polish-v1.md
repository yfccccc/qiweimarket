# SALES_ASSISTANT_POLISH_V1

## Version ID

`SALES_ASSISTANT_POLISH_V1` — 2026-09-12 — `LOCAL_ACCEPTANCE_PASS`

## Product Scope

仅打磨 MarketClaw 现有销售助手输出、页面结构和视觉。核心流程为人工粘贴客户原话、查看客户判断、编辑复制推荐回复、执行明确下一步；保留人工发送边界。完成条件为本地真实操作与相关回归通过，完成后停止，不执行发布。

## Baseline and Changes

基于 `45ac80b1cdf46b49cbb9f746fac389e5945384b4` 的现有工作目录。调整 `battle-console.tsx`、`globals.css`、现有销售回复模板和输出格式化函数。未修改数据模型、迁移、接口协议、权限、部署脚本或依赖。

客户判断复用现有意图，显示了解/咨询/比较/推进、关注点和高/中/低判断。回复取消自动填充长度，常见场景采用自然回应、关键问题和推进动作。资料与记录功能保留。

## Validation

本地合成数据库上的页面生成、复制、客户切换、已有入口及四种屏宽通过。8 类回复场景、原有输出质量、Fast Sales 合约、事实边界、客户上下文、范围和类型检查通过。详见 [验收报告](../acceptance/2026-09-12-sales-assistant-polish/REPORT.md) 及同目录执行结果。

## Related Versions

- [SINGLE_PRODUCTION_MIGRATION_POSTCHECK_V1](./2026-09-12-single-production-migration-postcheck-v1.md)：生产操作边界背景；本轮不更新或重演其部署过程。
- [NEXT_SHARP_SECURITY_PATCH_V1](./2026-09-09-next-sharp-security-patch-v1.md)：继承现有依赖基线，本轮不改变版本锁定。
- [TOPOLOGY_RECOVERY_CHAIN_V1](./2026-09-09-topology-recovery-chain-v1.md)：现有恢复链背景，本轮不改变部署与恢复工具。
- [MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1](./2026-09-07-main-aligned-sales-workspace-candidate-v1.md)：直接继承客户切换、三档回复、资料复制与单条沟通记录行为。
- [CONTENT_SUPPLY_TO_MARKETCLAW_NONPROD_INTEGRATION_V1](./2026-09-03-content-supply-arsenal-nonprod-integration-v1.md)：保留来源资产入口和内容边界，不改供给台流程。

## Risks and Release State

没有真实 Ark 调用或生产验收；本地通过不等于已发布。扩展同义句识别诊断为 16/20，本轮未扩大识别逻辑。独立本地验收库及构建缓存保留，删除另行授权。用户需要在正式发布前完成实际验收。

若需撤销，仅审阅并撤销本轮源文件差异；没有需要回滚的数据库结构变更。不要覆盖原有生产迁移记录或其他已存在的工作区修改。

`MARKETCLAW_PRODUCT_POLISH_RESULT=PASS`（本地范围），`PRODUCTION_DEPLOYED=false`，`CUTOVER_EXECUTED=false`。
