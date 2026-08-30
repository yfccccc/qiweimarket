# <Version ID>

## Metadata

- Version ID: `<VERSION_ID>`
- Date: `YYYY-MM-DD`
- Status: `PLANNED | IN_PROGRESS | COMPLETE | FAILED | ROLLED_BACK | BLOCKED`
- Modules: `<module or path list>`
- Baseline commit/tag/release: `<immutable baseline or NOT_APPLICABLE>`
- Result commit/PR/release: `<immutable result or PENDING>`

## Objective

说明本次修改要解决的问题、明确目标和范围边界。

## Baseline Before Change

记录修改前的代码、版本、生产/试点/开发状态，以及已知失败和未解决问题。未知信息必须标记为假设或风险，不能写成既有结论。

## Changes

逐项记录实际修改内容、涉及文件或模块，以及未修改的关键边界。

## Experiments, Tests, and Performance Results

记录执行命令、测试范围、通过/失败/未运行结果和必要的脱敏证据位置。性能任务还应记录测量方法、样本和比较基线。

## Success or Failure Analysis

说明结果成功或失败的直接原因。不得只写结论，必须能追溯到证据。

## Current Conclusion

明确当前可依赖的结论、适用范围和不能推出的结论。

## Known Risks and Open Items

- Known risks: `<risk or NONE>`
- Open items: `<item or NONE>`
- Assumptions requiring confirmation: `<assumption or NONE>`

## Rollback Conditions and Procedure

记录触发回滚的条件、可恢复边界和最小回滚步骤。纯文档任务也必须说明如何撤销治理变更。

## Related Versions

每条引用必须同时写明关系和原因，不允许只列 Version ID。

- `<RELATED_VERSION_ID>`
  - 关系：`<相同模块 / 相同问题 / 历史失败实验 / 兼容性或回滚依赖等>`
  - 原因：`<该原始记录为何会影响本次决策>`

若没有可引用的版本记录：

- `NONE — INITIAL_HISTORY`
  - 关系：首个版本记录，仓库尚无可追溯的原始版本记录。
  - 原因：明确历史缺失，并在下节列出用于交叉确认的 Git、测试和现有文档；不得虚构历史。

## Historical Records Actually Read

### Recent Versions

- `<VERSION_ID and original record path>`：`<恢复了什么最近上下文，以及对本次决策的影响>`

### Relevant Historical Versions Followed

- `<VERSION_ID and original record path>`：`<关系、继续追溯原因及具体决策影响>`

若不足 3 个版本或没有历史记录，明确写出缺失数量，不得补造记录。

## Historical Context Impact on Decisions

逐项说明读取的每个历史版本具体改变、限制或确认了哪些实现或设计决策。不得仅写“已参考”。

## Evidence

- `<path or immutable URL>` — `<description and optional SHA-256>`

## Index Update

- `docs/version-history/INDEX.md` updated: `true | false`
