# FRESH_HOLDOUT_RUNBOOK

本 runbook 只规定下一批真实 Holdout 的执行机制，不包含、生成或暗示任何未来客户输入。

## 输入边界

- 样本必须来自真实销售场景，且此前未被产品、开发者或验收脚本看见。
- 至少 20 条；不得复用 C1～C5、P01～P16、H01～H20 或 Synthetic corpus。
- 输入先独立锁定并记录 manifest hash，再冻结待测 Candidate。
- 锁定后不得因 Candidate 行为修改输入、标签、严重度或断言。

## First Pass 纪律

- First Pass 必须一次性在冻结 Candidate 上运行。
- 遇到失败不得边跑边修；首测输出、失败证据和原始判定永久保留。
- Synthetic 指标不得写入 real Pilot / Holdout 字段，也不得替代真实 Zero-Shot 结论。
- 上一批真实 Holdout `zeroShotPassRate=10%` 永久保留，不回写、不重算。

## 安全与放行

- 继续单独统计 fabricated customer fact、internal metadata、cross-customer isolation、stale、人工确认发送边界和 Arsenal precision。
- 任一 P0、事实编造、内部元数据泄漏或跨客户泄漏均阻止放行。
- Zero-Shot 通过率必须达到 85% 或以上，且既有发布门禁全部 PASS，才可评估 Controlled Team Pilot。
- 本轮 Candidate 即使通过 Synthetic，也只能标记 `readyForFreshHoldout=true`；不得标记 `readyForControlledTeamPilot=true`。

