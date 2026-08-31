# RC13_PRODUCTION_TOPOLOGY_BINDING_V1

## Metadata

- Version ID: `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
- Date: `2026-08-31`
- Status: `IN_PROGRESS`
- Modules: shared-host topology snapshot, candidate port binding, atomic Nginx switch, verified rollback, backup source selection
- Baseline commit/tag/release: `4e72ae716bb9e4f45e544545bdbb85126027bbeb` / `v1.0.0-rc13` / immutable RC13 pre-release and image
- Result commit/PR/release: `PENDING — local pure-operations remediation validated; Draft PR and production execution follow; RC13 objects remain unchanged`

## Objective

修复共享宿主运行手册与真实生产拓扑之间的偏差。真实活动版本为 RC11，监听 `127.0.0.1:3212`；RC9 暗槽继续占用 `127.0.0.1:3210` 且不得修改；RC13 只能使用只读确认后密封的空闲候选端口。部署和回滚必须绑定活动容器、镜像、共享存储、端口和 Nginx 前后哈希，任一漂移均 fail closed。本版本不修改应用代码、数据库模型、migration、RC13 Tag、Release 或镜像。

## Baseline Before Change

- 固定 RC13 commit、Tag、Release 和镜像身份一致，远端 CI、Release Gate 和 Release Image 已通过。
- 当前生产 Nginx vhost SHA-256 为 `257bb43216ec588c0484fd2080bbc25a4d09af38783fd0062f5ba8fdd3f72cb3`，22 个 MarketClaw inline upstream 均指向 RC11 `3212`。
- RC11 app/Caddy 健康且 restart count 为 0；RC9 app/Caddy 在 `3210` 健康且 restart count 为 0。
- `3213` 至 `3219` 的只读监听检查均为 0；本次优先绑定 `3213`，生产执行前仍须重新确认。
- 现行脚本固定把候选绑定到 `3210`，Nginx transformer 仅接受 `3202`，rollback 固定回到 `3202`；因此上一生产任务在任何变更前 `BLOCKED_SAFE`。
- 生产数据库已有 10 条完成 migration，名称集合 SHA-256 为 `7deb4e29750f29b3f06a45a0981988f07314c91e5ea418e4134e024be936bb67`，失败/未完成/回滚记录为 0。

## Changes

- Compose 候选端口改为无默认值的 `MARKETCLAW_CANDIDATE_PORT`，并要求复用密封的现有 MarketClaw 存储卷。
- 增加显式拓扑契约：活动、回滚、候选、暗槽端口；活动 app/Caddy、暗槽 Caddy；活动镜像 ID、存储卷；当前和迁移后 vhost SHA-256。
- 部署前逐项验证 RC11 活动端口、容器健康、镜像、存储、Nginx 哈希和 22 个 upstream；验证 RC9 暗槽仍在其密封端口；候选端口若被占用立即拒绝。
- Nginx transformer 改为接受显式活动端口，同时仍要求恰好 22 个已审位置；不根据版本名猜测端口。
- 生产执行发现宿主全局加载 vhost 目录中的 `*.conf`；将站点内显式 include 绑定为不匹配该全局通配的精确 `.inc` 路径，避免同一命名 upstream 被解析两次。首次迁移已自动恢复原配置，未发生切流。
- 原子脚本只允许 `migrate`、`switch-candidate` 和 `rollback-verified`。迁移先保持 upstream 指向已验证 RC11；切流前再次验证 RC11、RC9、RC13、镜像和哈希；回滚固定到密封的活动/回滚端口。
- 删除固定 RC5/RC8 upstream 模板；`health-check.sh` 与 `verify.sh` 不再默认使用 `3210`。
- `snapshot.sh` 记录动态端口和 vhost 哈希；`backup.sh` 支持显式 `verified-active` 来源及真实标注的 host-local/off-host 存储类别，并继续执行临时数据库恢复演练。
- 更新 RC8 保护门禁，增加端口冲突、错误回滚端口、错误哈希、错误活动端口和动态转换负向测试。

## Experiments, Tests, and Performance Results

- `npm ci`: PASS，0 vulnerabilities。
- Shell syntax、Node syntax、Compose YAML parse 与 `git diff --check`: PASS。
- `npm run test:rc8-shared-host`: PASS；22 个位置动态转换、端口占用、端口碰撞、错误回滚绑定和哈希异常均 fail closed。
- `npm run test:commercial-readiness`: PASS；3/3 商业化契约保持不变。
- `npm run lint`, `npx prisma generate`, `npx next typegen`, `npx tsc --noEmit`, `npm run build`: PASS。
- 以 3212 合成活动 fixture 验证动态 transformer：PASS，22/22 转为命名 upstream。
- 本次差异高置信 Secret scan: 0。
- Draft PR 首轮远端 lint 精确拒绝新版本记录中的共享宿主 Nginx 术语；最小修正仅把本记录完整路径加入既有 `sharedHostNginxExceptionFiles`，同时删除已不存在固定 upstream 模板的例外。该修正不放宽目录范围或其他术语。
- Draft PR 第二轮 CI 全部 PASS；Release Gate 的隔离 Compose 用例仍未提供新契约要求的候选端口和外部存储卷。最小修正仅在原测试步骤显式创建/清理合成存储卷并传入 runner 内测试端口；workflow triggers、permissions、发布目标和步骤拓扑保持不变。
- 生产只读快照：RC11/3212、RC9/3210、候选 3213 空闲、数据库 migration 集合和容量均已确认；没有启动 RC13、执行 migration 或切流。
- Draft PR 远端 CI/Release Gate 与生产备份、恢复、候选、切流、观察：`PENDING`。

## Success or Failure Analysis

本地修复消除了所有活动脚本中的 3202/3210 固定执行路径，并把真实生产事实变为可验证、可哈希的显式输入。它不是简单字符串替换：候选端口占用、活动容器或镜像漂移、存储漂移、暗槽漂移、Nginx 哈希漂移、回滚端口不同于活动端口都会阻止后续动作。最终成功仍取决于 Draft PR 远端门禁以及生产备份、恢复演练、RC13 候选和一次切流观察。

## Current Conclusion

纯运维拓扑修复已通过本地门禁，可以进入独立 Draft PR。固定 RC13 应用镜像保持不变；本记录尚不宣称已部署或已完成真实企业微信验收。

## Known Risks and Open Items

- Known risks: 生产 RC11 没有可见 Compose/env-file 标签，正式候选需通过 root-only 临时运行时配置引用复用其现有配置，并在容器启动后删除临时凭据文件；不得记录值。
- Open items: Draft PR 远端 CI/Release Gate；生成并密封真实 3212→named-upstream 的迁移后 vhost 哈希；数据库备份与恢复演练；RC13 候选、最多一次切流和至少 15 分钟观察。
- Assumptions requiring confirmation: `3213` 仅在只读快照时为空闲；生产启动前必须重新验证，不能把该快照当作永久租约。

## Rollback Conditions and Procedure

若远端门禁失败、拓扑绑定漂移、3213 被占用、RC11 或 RC9 状态变化、备份/恢复失败、migration 不兼容、候选门禁失败，则切流前 `BLOCKED_SAFE`。若已切流后出现健康、认证、权限、租户、重复写入、关键路由、持续 5xx、重启或企业微信回调 P0/P1，则仅执行 `rollback-verified`，原子恢复到密封的 RC11 活动端口并重新验证。若 schema 不向后兼容，必须执行已演练的数据库恢复；未证明前不得切流。

## Related Versions

- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
  - 关系：同一共享宿主部署身份和 migration 契约的直接前置版本。
  - 原因：保留固定 Tag/digest/revision 与动态 migration 集合，同时修复其仍遗留的 RC8/RC5 端口拓扑。
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`
  - 关系：同一固定 RC13 镜像的安全前置版本。
  - 原因：本次必须继续使用已验证的 0 CRITICAL/HIGH 固定镜像，不得通过重建镜像修复运维拓扑。
- `COMMERCIAL_READINESS_SPRINT_V1`
  - 关系：候选和切流门禁共享认证、租户、重复写入、Fixture 与人工发送边界。
  - 原因：纯运维修复不得改变这些业务契约，且生产验证不得自动发送真实客户消息。
- `VERSION_CONTEXT_GOVERNANCE_V1`
  - 关系：版本上下文、证据、风险和索引治理依赖。
  - 原因：本次跨文件生产运维修复必须记录真实历史、测试、阻塞和回滚条件。

## Historical Records Actually Read

### Recent Versions

- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`：恢复固定发布身份、动态 migration 集合和切流前 fail-closed 结论。
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`：恢复固定镜像、0 CRITICAL/HIGH 和不得修改业务依赖/镜像的边界。
- `COMMERCIAL_READINESS_SPRINT_V1`：恢复认证、租户、重复写入、Fixture、人工发送和不得虚报生产验证的边界。

### Relevant Historical Versions Followed

- `VERSION_CONTEXT_GOVERNANCE_V1`：直接规定本次需新增原始记录、Related Versions 和索引。
- RC8/RC9/RC11/RC12 没有完整对应的原始版本记录；通过固定 Git 历史、共享宿主 Runbook、仓库外预部署证据和生产只读快照交叉确认，不把缺失历史推测成结论。

## Historical Context Impact on Decisions

- RC13 部署契约决定继续使用无默认值的 Tag、digest、revision 与动态 migration 状态，新增拓扑绑定而不回退身份保护。
- 容器安全记录决定固定 RC13 镜像完全不变，所有修复只在运维脚本、测试和记录中完成。
- 商业化记录决定生产候选必须重验业务边界，且真实企微消息只能保留为人工确认项。
- 治理记录决定把上一任务的 `BLOCKED_SAFE` 作为真实基线，并明确 3213 空闲状态需要在生产前重新确认。

## Evidence

- Local branch `codex/rc13-production-topology-binding-v1`: pure-operations diff and required local gates PASS; commit/PR pending.
- Repository-external production topology and deployment evidence: generated during the separately authorized controlled execution; no secret values recorded.

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
