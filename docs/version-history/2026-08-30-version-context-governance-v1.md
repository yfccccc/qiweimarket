# VERSION_CONTEXT_GOVERNANCE_V1

## Metadata

- Version ID: `VERSION_CONTEXT_GOVERNANCE_V1`
- Date: `2026-08-30`
- Status: `COMPLETE`
- Modules: `AGENTS.md`, `docs/version-history/`
- Baseline commit/tag/release: `c9328264ce76f755ee4062f82e22b3d91886ed89` on `feature/marketclaw-human-ui-phase1-v1`; product baseline remains `v1.0.0-rc11` / `ac705212692307c24d9e378f59e4b91c176c5e67`
- Result commit/PR/release: `PENDING`; this task creates repository governance documentation only

## Objective

建立强制版本上下文检索机制，使后续较大修改先恢复最近状态，再按直接相关性追溯原始历史结论，并在修改后留下可定位、可验证的新版本记录。

## Baseline Before Change

- 根目录已有 `AGENTS.md`，其规则要求 Codex 先阅读清爽重构总纲并遵守产品和部署边界。
- 仓库没有 `docs/version-history/`、版本索引或统一的原始版本记录模板。
- GitHub Releases 已保存 RC5 至 RC11 的发布说明；`docs/operations/` 保存发布标准、运行手册和操作证据。这些资产按原用途保留，但不能代替逐次修改的原始版本记录。
- 因缺少历史目录，本次无法读取最近 3 个原始版本记录，也没有可递归追溯的 `Related Versions`。该缺失已明确记录，没有虚构历史结论。

## Changes

- 保留 `AGENTS.md` 原有规则，并加入完整的 `Version Context Retrieval（强制版本上下文检索）` 规则。
- 新建 `docs/version-history/INDEX.md`，只承担版本定位职责。
- 新建 `docs/version-history/TEMPLATE.md`，覆盖修改前检索、修改结果、风险、回滚、相关版本和实际读取历史等必填内容。
- 创建本条首个原始版本记录，使机制从建立时起具备索引、模板和可追溯实例。
- 未修改任何应用、API、数据库、权限、租户、AI、企业微信、部署或生产配置。

## Experiments, Tests, and Performance Results

- 只读盘点仓库 Markdown、Release/Version 命名文件和 `docs/` 目录，确认不存在统一版本历史目录。
- 检索完整 Git 历史中的 `Version Context Retrieval` 与“版本上下文”，未找到既有规则或记录。
- 只读核验 GitHub Releases，确认 RC5 至 RC11 Release Notes 继续作为发布资产存在。
- 校验根级 `AGENTS.md` 可从 Git 根目录定位，并验证规则标题、索引、模板和首条记录之间的链接与必填字段。
- 本任务为文档治理变更，不运行应用构建或业务测试。

## Success or Failure Analysis

治理机制建立成功，因为根级 Codex 指令、定位索引、原始记录模板和首条实例同时存在；历史缺失被显式处理，而不是用 Release 摘要或 Git 提交信息伪装成原始版本记录。

## Current Conclusion

后续触发范围内的任务必须执行 `Recent Context + Relevant Historical Context`。最近 3 个版本用于恢复当前状态，`Related Versions` 用于按当前任务相关性继续追溯；索引、Commit、PR 和 Release 摘要均不能替代会影响决策的原始版本记录。

## Known Risks and Open Items

- Known risks: 早于本机制的修改没有标准化原始版本记录，未来只能通过现有 Git、测试、Release Notes 和专题文档交叉确认。
- Open items: 后续较大修改应逐步积累真实版本记录；不得为补齐数量而回填或虚构历史。
- Assumptions requiring confirmation: `NONE`。

## Rollback Conditions and Procedure

如果该机制与后续仓库治理决定冲突，可在评审后移除 `AGENTS.md` 中新增章节并删除本次创建的 `docs/version-history/` 文件。回滚不得改动 `AGENTS.md` 原有规则，也不得删除其他版本记录。

## Related Versions

- `NONE — INITIAL_HISTORY`
  - 关系：首个版本记录，仓库此前没有统一的原始版本记录。
  - 原因：必须明确历史缺失；本次使用当前 Git、GitHub Releases、发布标准、清爽重构总纲和 README 交叉确认，而没有虚构 Related Versions。

## Historical Records Actually Read

### Recent Versions

- 原始版本记录数量：`0`。规则要求不足 3 个时读取全部，因此本次没有可读取的最近版本记录。

### Relevant Historical Versions Followed

- `NONE`。没有包含 `Related Versions` 的既有原始记录可供递归追溯。

用于历史缺失交叉确认的非版本记录材料：

- `AGENTS.md`：确认原有 Codex 硬性规则，新增内容必须保留这些规则。
- `docs/MARKETCLAW-CLEAN-REBUILD-CHARTER.md`：确认产品、技术和部署治理边界。
- `docs/operations/MARKETCLAW_V1_RELEASE_STANDARD.md`：确认既有发布资产和 Release 链定位。
- `README.md`：确认当前仓库定位和受控部署模式。
- Git tags 与 GitHub Releases：确认 RC5 至 RC11 发布历史存在，但不把 Release 摘要当作本机制要求的原始版本记录。

## Historical Context Impact on Decisions

- 原 `AGENTS.md` 和清爽重构总纲决定了本次只追加治理规则，不重写或放宽既有范围边界。
- 发布标准决定保留 GitHub Release 与 `docs/operations` 的现有用途，不把版本索引扩展成第二套发布系统。
- 历史缺失决定本次创建首条记录并显式标记 `INITIAL_HISTORY`，而不是伪造最近 3 个版本。

## Evidence

- `AGENTS.md` — 根级强制规则。
- `docs/version-history/INDEX.md` — 版本定位索引。
- `docs/version-history/TEMPLATE.md` — 原始版本记录模板。
- `docs/version-history/2026-08-30-version-context-governance-v1.md` — 本次原始版本记录。

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
