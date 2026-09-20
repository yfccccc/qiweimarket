# V113_PRODUCTION_RELEASE

- 日期：2026-09-21；状态：`TECHNICAL_RELEASE_PASS_REAL_SCAN_PENDING`。
- 唯一目标：发布企业微信首次安装与重新授权恢复修复，并推进到“优势文化”管理员真实安装测试扫码验收。
- 正式源码：`e6d6224b8be3485da8eb47352e1f7bee44916411`。
- 正式版本：`v1.1.3`。
- 正式镜像：`ghcr.io/yinuocheng123-cloud/marketclaw@sha256:4e9c9aaa359adb6e8da0f23cc32ae963a6accc33fc4a5aa925b5932604abee55`。

## 发布结果

- GitHub PR #46 已合并；合并提交、OCI revision、OCI version 与固定 digest 一致。
- 官方 OCI 制品经本地逐 blob 校验后导出并通过加密 SSH 离线传输。离线包 SHA-256 为 `aae6a360ddcec547565b6c8970bdc5975f794ef48f9064e6676465329381bb22`；生产导入后的 RepoDigest、Image ID 与授权 digest 完全一致。
- 迁移前备份 `20260920T163127Z` 完成数据库 dump、存储归档、隔离数据库恢复、24 张表计数及逐文件校验。备份不包含明文凭据。
- 唯一增量 migration `20260920143000_wecom_authorization_attempt` 已成功应用。数据库 migration 集合为 13，失败、未完成及回滚记录均为 0；不得用数据库重置处理该迁移。
- v1.1.3 候选在 `127.0.0.1:3224` 通过容器健康、`/api/health`、受保护 build-info、固定镜像身份、完整 migration 集合、登录页及管理/API 未认证边界检查。
- Nginx 已原子切换到 `127.0.0.1:3224`，公网 `https://market.zhengmu.cn/api/health` 连续返回 HTTP 200，TLS 证书有效。数字云店现有站点检查无 5xx，未修改其 vhost 或应用。
- `MARKETCLAW_KNOWLEDGE_V1_ENABLED=true` 保持启用。登录页可用；企业知识库、销售和管理 API 继续要求有效 session。固定制品 CI 与候选环境的核心流程、知识能力及租户隔离门禁通过。
- 发布后数据库中 `WecomAuthorization`、active 授权及 `WecomAuthorizationAttempt` 均为 0，符合尚未执行真实扫码的状态；未创建或改变杭育授权关系。

## 回滚

- v1.1.2 保持为 N-1，应用与 Caddy 在 `127.0.0.1:3222` healthy，固定镜像为 `sha256:8faa156a67d175f2be31c5d14ebcd826173f10fe375f9220226a3d5369c4b7e6`。
- 切流证据目录已生成 VERIFIED rollback snapshot；发生公网、登录、租户身份、知识库、Sales、租户隔离或数据硬故障时，原子切回 3222。
- 新表为向后兼容的独立授权尝试记录。应用回滚到 v1.1.2 时保留该表；只有确认需要数据库恢复时才使用已验证的迁移前备份。
- v1.1.1、RC11、历史备份及恢复资产本轮均未删除。

## 待负责人验收

- 技术发布完成，真实扫码待验收。服务商入口：企业微信服务商管理后台 → 应用管理 → 本地应用 → MarketClaw 应用详情 → 页面右上角“安装测试”。
- 负责人使用“优势文化”系统管理员扫码一次后，必须取得 `create_auth`/换码/开通成功、授权状态 `active`、CorpID 到正确企业映射以及管理员登录证据，才能把企业接入标记为完成。
- 若页面提示需要重新授权，应从上述“安装测试”入口重新扫码取得新的 AuthCode；不得复用旧 AuthCode，也不得仅依赖 `change_auth` 恢复。

## 执行偏差

- 原生产主机直拉 GHCR 时，镜像层传输长时间未完成；改用已授权的本地固定 digest 拉取、逐 blob 校验、OCI 离线传输及生产导入。制品身份未改变。
- 首次迁移命令继承的 Docker `--env-file` PATH 带引号，`npm` 在实际迁移前以 `spawn sh ENOENT` 退出；数据库保持 12 个 migration。随后仅传递 `DATABASE_URL` 并使用镜像内绝对 Prisma 路径，唯一 migration 成功应用。
- 候选 Caddy 刚启动时正式部署脚本立即检查到 `health=starting` 并停止；约 15 秒后容器自然进入 healthy，随后完整候选门禁通过。未在门禁通过前切流。
- `assets.cnzhengmu.com` 当前无 DNS 解析；本轮未改其配置。已核实实际数字云店站点 `m.cnzhengmu.com` 无 5xx。

## Related Versions

- `WECOM_INSTALL_RECOVERY_V1`：本次发布的代码、迁移、并发去重、恢复边界与脱敏日志来源。
- `WECOM_THIRD_PARTY_FIRST_AUTH_V1`：继续使用 SuiteID/CorpID 服务端身份关系，禁止按企业名称绑定租户。
- `TOPOLOGY_RECOVERY_CHAIN_V1`：使用命名拓扑、原子 upstream 切换及可信回滚快照。
- `STABLE_RELEASE_TAG_COMPATIBILITY_V1`：固定正式 tag、OCI version/revision 与 digest 的发布身份约束。
- `ENTERPRISE_KNOWLEDGE_MVP_V1` 与 `ADMIN_CONSOLE_V112`：知识库开关、管理后台、Sales 和租户隔离保持现有行为。
