# MarketClaw 接手入口（2026-12-03，Asia/Shanghai）

本分支用于交接，不是发布版本。所有者要求停止当前生产操作，将修改上传 GitHub 后由家人接手。不要直接部署或整体合并工作区快照。

## 先看这里

生产最后一次实际观察：ecs-197424，原 v1.4.40 应用容器仍 running / healthy。新 Secret 尚未完成生产修复，真实登录、读取、回复均未验收通过。

- 生产源码：`5e21061809d6fa3991da13aae4f3cab24c148a9f`。
- 原容器：`marketclaw-v145-7dd942a-app-1`。
- 完整 ID：`a9a8baf23164afcc6c431cb38a4bcf6b517360ea28e2eaa90677bfc107e05daf`。
- 原镜像 ID：`sha256:cc73c1af6db1dfb04a79dc1916cdb8f5cc0a041ff056d773bf586044ea84dd0d`。
- 生产环境未做代码升级、数据库迁移或其他服务重启。

## 已确认根因与本次失败点

1. 原生产 SuiteSecret 请求腾讯：HTTP 200，errcode 40001，未取得 Token。当前官方 Secret 曾成功取得 Token；不得再把 OAuth 代码、审核或 Ticket 当作已证实根因。
2. 成功返回可以没有 errcode。脚本成功条件已修为 HTTP 200、非空 suite_access_token、正整数 expires_in，且 errcode 缺失或明确为 0。
3. 所有者本次隐藏输入后，现场显示 `ENV_DIFF_FIELDS=[]`、腾讯验证成功，然后 `FIX_STOPPED_PHASE=CREATE_STOPPED_APP`、`ROLLBACK=PASS; OAUTH_REMAINS_UNFIXED`。此阶段在写生产配置、停止原容器之前。
4. 随后的单次不启动容器创建核验取得 `CREATE_HTTP=201`、`Config_DIFF_FIELDS=[]`、`HostConfig_DIFF_FIELDS=["OomKillDisable"]`、`MOUNTS_MATCH=True`、`NETWORK_NAMES_MATCH=True`、`TEMP_REMOVED=true`。因此已复现的是创建后属性比较失败，不是 Docker 创建接口失败；没有非成功 Docker HTTP 错误码。
5. 新候选仅在原 OomKillDisable 为 false、新值为 null、Docker /info 明确报告不支持 OomKillDisable 时作等价比较。true 不允许归一化，其余 HostConfig、Config、镜像、环境、网络、卷检查保留。依据：[Moby daemon 对不支持 OomKillDisable 的处理](https://github.com/moby/moby/blob/master/daemon/daemon_unix.go)。原/新字段具体值及宿主能力尚未输出取证；若条件不同，新门禁仍会停止。

## 当前脚本状态，避免用错版本

- `current-repair/fix-suite-secret.py` 是最新本地候选，SHA256：`c837a246bdd9fd79be3cb2c299a65657027406e1c01b333b400f2083935fa875`。
- 同目录八块命令已与该文件重新打包并核对逐字节一致，各块小于 2000 字符。不是要求所有者手动拼接。
- 新 OOM 比较修正 **尚未传至服务器、未执行、未完成 Python 运行时语法检查或真实重建验收**。不能把打包校验当作修复成功。
- 服务器现有脚本仍为旧 SHA256 `17bc75474477585a7935c5b111dc77dc5f14f330601efe179f48d1cdcb31b209`，位于现有 Bash 的 `$MCFIX/fix-suite-secret.py`。以前观察到目录 `/opt/marketclaw/release-runner/secret-fix.38FTNu`，实际操作前从现有会话确认，不能猜路径。
- 失败进程已退出，原执行目录已经有受限权限的备份和 original.json。原脚本禁止在这个目录重复执行；不要删除备份或绕过该门禁，应保留旧记录，在新的受限执行目录运行已审查修正。
- 新 Secret 未由助手读取或留存，原进程退出后不能恢复其内存。继续修复确需所有者再次在真实隐藏提示输入一次当前官方 Secret，不重新生成或更换。
- 在配置修改前仍需单次官方验证；失败不得修改。只修正已解析的活动/候选 runtime.env 及后续发布来源，环境仅 WECOM_SUITE_SECRET 变化。
- 应用健康后保留旧容器。直到所有者确认真实全新 OAuth 登录，才允许输入 `NEW_OAUTH_PASS`。该确认后原脚本会删除旧的已停止容器对象；确认前回车或失败会回滚。不得用健康接口或已有 Session 代替此确认。

## 接手源码与既有成果

本分支根目录源码保持生产 v1.4.40 基线。`workspaces/<工作区>/files/` 保存盘点得到的未提交源码及非敏感文档，`SOURCE-MANIFEST.json` 记录每个文件的原工作区、基线 commit、原分支和 SHA256。这些目录是独立快照，不是已经集成或验证的版本。

重点：

- `customer-loop-20261122`：PR118 工作区未提交的登录、DataZone 知识协议、读取检查点、Prisma 和相关测试修改。包含数据库候选变更，不得直接在生产执行迁移。
- `current-repair`：本次凭证修复脚本和两条既有脱敏只读命令。
- `current-reply-abort`：现有按需分析开发候选交付记录及类型检查材料。
- 其他历史工作区的候选及原始运维资料仍保存在本地。

已经在 GitHub 的关键开发线：

- [当前关闭/重开修正](https://github.com/yinuocheng123-cloud/qiweimarket/tree/codex/current-reply-abort-20261202)，commit `6b9ca7502eb245b95bd38a3668b350806c03086c`。
- [按需会话候选](https://github.com/yinuocheng123-cloud/qiweimarket/tree/codex/on-demand-conversation-engine-20261130)。
- [PR118](https://github.com/yinuocheng123-cloud/qiweimarket/pull/118)、[PR119](https://github.com/yinuocheng123-cloud/qiweimarket/pull/119)、[PR120](https://github.com/yinuocheng123-cloud/qiweimarket/pull/120)。候选不得当成生产验收。
- 已通过正式门禁 Run 46796319717、构建及独立启动 Run 46793628726，直接复用，不重跑。
- 诊断候选 `d0b58ec66a2d091de3b056bdc177f387fef621b6`；镜像 `ghcr.io/yinuocheng123-cloud/marketclaw@sha256:9ecbfbbaa78a7d0ad0d70127c0a2db4e08754fc05d7d81e70ed36bd7ab44a442`。此次同镜像 Secret 修复无需构建该镜像或升级生产版本。

## 登录之后的剩余业务

既有配置证据：pilotConfigPresent=false、targetMapPresent=false，需在合法授权范围恢复 DataZone 六字段试点配置、目标映射、程序配置和事件通知；不得关闭试点或 RSA 指纹校验，不得放宽企业/员工隔离。

回复程序协议要求 three-strategy-v4，简短、标准、详细独立生成，每档独立引用真实企业知识，可核原文和哈希。不能复制单一 recommended_reply 冒充三档。

必须真实验收：手机和电脑全新 OAuth；当前客户真实消息；三档回复与引用；三条新消息连续分析；打开才分析、关闭即停止；客户/员工隔离；人工编辑和复制保护；不自动发送。以上均未获得全部 PASS。

## 上传边界

上传源码、配置模板及经扫描的项目文档；不上传真实 production.env/runtime.env、Secret/Token/Ticket、数据库、生产备份、浏览器会话、原始日志或客户消息。被排除的运行数据与历史大体积证据保留在本机，不属于源码丢失。没有新建 PR、运行 CI、构建镜像、合并正式分支或进一步操作生产。

UNIQUE_GOAL=将现有修改完整交接给接手人，保留生产安全状态
DEVIATION_VALUE=0
DEVIATION_STATUS=按所有者要求停止生产修复并转为交接
GOAL_PROGRESS=源码交接进度以 GitHub 实际提交为准；业务恢复仍未通过
PROGRESS_DELTA=已定位容器创建后单字段比较失败，最小修正仅在本地
已完成=腾讯验证成功；原容器回滚及健康确认；临时容器清理；源码快照与敏感信息隔离
BLOCKER=业务恢复和新 OOM 比较修正尚未真实验收；控制台自动输入失效后已停止生产操作
NEXT_SINGLE_ACTION=接手人从当前脚本的 OOM 字段比较修正继续，先确认原/新字段值与 Docker 能力，再受控重建并完成真实 OAuth 验收
