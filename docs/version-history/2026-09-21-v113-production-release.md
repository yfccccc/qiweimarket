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
- 入口代理已原子切换到 `127.0.0.1:3224`，公网 `https://market.zhengmu.cn/api/health` 连续返回 HTTP 200，TLS 证书有效。数字云店现有站点检查无 5xx，未修改其站点配置或应用。
- `MARKETCLAW_KNOWLEDGE_V1_ENABLED=true` 保持启用。登录页可用；企业知识库、销售和管理 API 继续要求有效 session。固定制品 CI 与候选环境的核心流程、知识能力及租户隔离门禁通过。
- 发布后数据库中 `WecomAuthorization`、active 授权及 `WecomAuthorizationAttempt` 均为 0，符合尚未执行真实扫码的状态；未创建或改变杭育授权关系。

## 回滚

- v1.1.2 保持为 N-1，应用与 Caddy 在 `127.0.0.1:3222` healthy，固定镜像为 `sha256:8faa156a67d175f2be31c5d14ebcd826173f10fe375f9220226a3d5369c4b7e6`。
- 切流证据目录已生成 VERIFIED rollback snapshot；发生公网、登录、租户身份、知识库、Sales、租户隔离或数据硬故障时，原子切回 3222。
- 新表为向后兼容的独立授权尝试记录。应用回滚到 v1.1.2 时保留该表；只有确认需要数据库恢复时才使用已验证的迁移前备份。
- v1.1.1、RC11、历史备份及恢复资产本轮均未删除。

## 待负责人验收

- 技术发布完成；按负责人 2026-09-21 指令，真实扫码验收暂时暂停。恢复时的服务商入口：企业微信服务商管理后台 → 应用管理 → 本地应用 → MarketClaw 应用详情 → 页面右上角“安装测试”。
- 负责人使用“优势文化”系统管理员扫码一次后，必须取得 `create_auth`/换码/开通成功、授权状态 `active`、CorpID 到正确企业映射以及管理员登录证据，才能把企业接入标记为完成。
- 若页面提示需要重新授权，应从上述“安装测试”入口重新扫码取得新的 AuthCode；不得复用旧 AuthCode，也不得仅依赖 `change_auth` 恢复。

## 执行偏差

- 原生产主机直拉 GHCR 时，镜像层传输长时间未完成；改用已授权的本地固定 digest 拉取、逐 blob 校验、OCI 离线传输及生产导入。制品身份未改变。
- 首次迁移命令继承的 Docker `--env-file` PATH 带引号，`npm` 在实际迁移前以 `spawn sh ENOENT` 退出；数据库保持 12 个 migration。随后仅传递 `DATABASE_URL` 并使用镜像内绝对 Prisma 路径，唯一 migration 成功应用。
- 候选 Caddy 刚启动时正式部署脚本立即检查到 `health=starting` 并停止；约 15 秒后容器自然进入 healthy，随后完整候选门禁通过。未在门禁通过前切流。
- `assets.cnzhengmu.com` 当前无 DNS 解析；本轮未改其配置。已核实实际数字云店站点 `m.cnzhengmu.com` 无 5xx。

## 生产账号体系与模型只读核查

### 当前模型

- 生产 v1.1.3 实际运行配置为 `volcengine-ark`，模型 ID 为 `doubao-seed-2-0-lite-260215`，API 主机名为 `ark.cn-beijing.volces.com`；运行架构为 `v3`，候选确认标志为 `true`，销售响应模式为 `fast`。
- Ark 凭据存在但未读取或输出；Dify 凭据和 workflow 均不存在。生产 `AUTH_MODE=required`、`NODE_ENV=production`，测试会话在边缘返回 401，mock/demo 登录未启用。
- 当前代码没有备用模型。V3 和 Fast Sales 的 provider 失败、超时或输出校验失败均安全失败，不切换到另一个模型，也不使用可见的 V2/mock 回退。
- 管理后台的 AI 状态来自配置完整性诊断：它确认 provider、模型、主机格式、凭据存在和适配器可用，但不发起在线模型健康调用。因此该状态不能单独作为真实调用证明。
- 生产数据库有 7 条 `BattleRecord`，时间范围为 2026-09-13 至 2026-09-19；这些记录的 `analysisJson` 均未保存 provider、模型 ID 或 providerCallCount。v1.1.3 容器日志同样没有 provider/model 调用行或 provider 失败行。现有离线验收记录明确写有 `realProviderCalled=false`。
- 结论：可以确认“生产配置模型”和“代码发请求时使用的模型”均为上述豆包模型；现有证据不能确认哪一条历史业务记录真实调用过该模型，也不能把配置就绪写成实际调用成功。本轮没有新增付费调用。

### 角色、入口与权限

- 生产数据库当前只有“原配精材”一个企业、1 个 `admin` 和 1 个 `sales`。应用角色类型只实现 `admin` 与 `sales`，没有 platform/super-admin 角色，也没有创始记平台企业或平台总后台入口。
- 统一密码登录入口为 `/login`。登录成功后签名 session 只保存邮箱；每次服务端鉴权再按邮箱读取启用的用户、角色和 `enterpriseId`，客户端不能选择企业。
- 企业管理员入口为 `/admin`，包含企业概览、企业成员、企业知识库和销售资料。`requireAdminIdentity()` 强制 `admin` 角色；管理 API 所有查询和写入均使用 session 派生的 `enterpriseId`。
- 企业管理员可以新增同企业 `admin` 或 `sales` 并查看成员角色和状态。当前没有成员角色修改、启停或删除接口，因此“完整管理成员与权限”只实现了新增和查看，尚未闭环。
- 员工入口为 `/`，企业微信侧边栏页面位于 `/wecom-sidebar/*`。Sales、客户、状态和工作台 API 使用 `requireApplicationIdentity()`，随后用服务端身份的 `enterpriseId` 约束客户、BusinessPack、武器库和记录。`sales` 访问管理 API 会被拒绝。
- 企业微信免密码入口为 `/api/wecom/oauth/start`，但只允许本地存在 `active` 授权且员工已有 `WecomEmployeeBinding` 时建立 session；它不是绕过认证的入口。

### 企业知识库与租户边界

- 企业管理员可在 `/admin/knowledge` 粘贴文字或上传 TXT/MD，并查看本企业已导入资料列表。生产知识开关为 `true`，当前“原配精材”知识资料数量为 0。
- 上传接口拒绝表单中的 `enterpriseId`，只使用管理员 session 派生的企业身份。创建、去重、列表和销售检索均以 `enterpriseId` 过滤；销售检索只读取当前员工企业的 `KnowledgeSource`。
- 当前没有知识删除或版本功能，符合 v1.1.2 已锁定范围，但“完整管理知识库”目前只包含上传、列表和使用。
- 源码与已有隔离门禁未发现跨企业访问路径。生产只有一个企业，因而本轮无法用真实第二企业账户形成生产双租户实证；结论是服务端边界已实现、生产多租户实证仍缺失，不能用单租户现状替代双租户验收。

### 杭育授权与合法登录

- 生产中 `WecomAuthorization=0`、active 授权为 0、`WecomEmployeeBinding=0`、授权尝试为 0；数据库也没有杭育企业或杭育用户。只读核查没有重置授权、新建管理员或修改认证。
- 因本地没有杭育 active 授权与员工绑定，当前 MarketClaw 不能通过企业微信 OAuth 恢复杭育登录。即使企业微信服务商侧仍显示旧授权，当前应用也不会仅凭外部状态或企业名称建立租户 session。
- `/login` 是无需重新扫码的合法入口，但只适用于数据库中已有、已启用且有密码的账号；当前没有杭育账号。因此杭育目前没有已证实可用的免重扫登录路径。

### 最小下一步

- 先补“平台管理员”最小闭环设计：新增独立 platform-admin 身份和平台企业列表/进入企业管理入口，同时保持企业管理员只能管理自己的成员、权限和知识库；在实现前不要把现有企业 `admin` 提升为平台管理员。
- 在同一改动中补企业管理员的成员角色修改和启停能力，并用两个真实隔离测试企业完成跨企业成员、知识、客户和检索拒绝验收。杭育是否重新授权应在平台账号闭环确认后单独决定，当前继续保持扫码暂停。

## Related Versions

- `WECOM_INSTALL_RECOVERY_V1`：本次发布的代码、迁移、并发去重、恢复边界与脱敏日志来源。
- `WECOM_THIRD_PARTY_FIRST_AUTH_V1`：继续使用 SuiteID/CorpID 服务端身份关系，禁止按企业名称绑定租户。
- `TOPOLOGY_RECOVERY_CHAIN_V1`：使用命名拓扑、原子 upstream 切换及可信回滚快照。
- `STABLE_RELEASE_TAG_COMPATIBILITY_V1`：固定正式 tag、OCI version/revision 与 digest 的发布身份约束。
- `ENTERPRISE_KNOWLEDGE_MVP_V1` 与 `ADMIN_CONSOLE_V112`：知识库开关、管理后台、Sales 和租户隔离保持现有行为。

## 企业独立使用最小闭环（本地候选）

- 分支：`codex/platform-enterprise-minimum-loop`；基线：`10a5e215ff5184e83d1ebf447027e9fb433ab392`。该候选尚未合并、发布或部署，生产继续运行 v1.1.3，企业微信真实扫码继续暂停。
- 新增独立 `PlatformAdmin` 身份和 `/platform` 平台入口。首位平台管理员只能通过显式一次性初始化命令创建；脚本拒绝已有平台管理员和企业账号邮箱冲突，不会把现有企业管理员提升为平台管理员。
- 平台管理员只能列出企业元信息并创建企业、首位企业管理员和默认 BusinessPack；没有跨企业代登录入口，也不返回知识、客户或销售内容。
- 新增 `EnterpriseWebsiteProvisioning`，网站开通单独记录。平台开通不会创建 `WecomAuthorization`；企微仍以 SuiteID、CorpID 和受验证绑定为身份依据，不按企业名称合并租户。
- 企业管理员可以在 `/admin/members` 修改本企业成员的 `admin`/`sales` 角色及启停状态。服务端拒绝 `platform_admin`，数据库事务锁和 Serializable 重试共同保证并发操作后仍至少保留一名已启用企业管理员。角色或状态变化会在旧 session 的下一次服务端鉴权时生效。
- 登录仍使用 `/login`：平台管理员默认进入 `/platform`，企业管理员默认进入 `/admin`，员工默认进入 `/`。v1 session 继续按企业身份兼容，新的 v2 session 明确区分 `platform` 与 `enterprise` 主体。
- 增量 migration `20260921143000_platform_enterprise_admin_loop` 仅新增两张独立表、索引和外键，不修改现有企业、用户、知识、客户、企微授权或销售表。应用回滚到 v1.1.3 时保留新增表即可；旧版本不会读取它们，不执行破坏性 down migration。

### 本地验收证据

- 全新隔离 PostgreSQL 数据库从零应用 14/14 migrations，`prisma validate`、`prisma migrate status`、TypeScript、正式 build、lint 和 scope-guard regression 均通过。
- `ENTERPRISE_PLATFORM_MINIMUM_LOOP_PASS`：真实浏览器完成平台创建两家企业 → 首位管理员登录 → 添加管理员/员工 → 上传各自知识 → 员工创建客户并在 Sales 分析中引用本企业知识。
- 同一验收验证平台私有数据访问被拒绝、跨企业成员/知识/客户/BusinessPack 和直接 API 请求被拒绝、企业管理员不能授予平台角色、停用与降权影响旧会话、并发降权不能移除最后一名有效管理员、跨企业并发创建同邮箱仅一方成功。
- 网站开通的两家测试企业均有 `EnterpriseWebsiteProvisioning`，`WecomAuthorization` 为 0；测试结束后 fixture 清零，未使用生产数据。
- 回归通过：`V1_AUTH_BOUNDARY_PASS`、`PILOT_MULTI_USER_PASS`、知识上传/检索/引用/租户隔离、客户上下文、RC11 API tenant contract，以及企微授权跨进程、崩溃恢复、migration rollback compatibility、日志脱敏和租户隔离套件。
- `test:local-loop` 在当前 main 基线已因页面文案断言“下一步怎么做”与现有组件不一致而失败；该脚本不在当前 CI 工作流，本轮未修改相关销售 UI 或为其扩大范围。
- GitHub PR #49 已以非 Draft 状态提交审查。GitHub Actions 的 10 个检查均在执行任何 step 前结束，注解明确为账号近期付款失败或 spending limit 限制；这是平台级执行阻塞，不能记为 CI PASS，也没有仓库测试失败证据。恢复 Actions 执行额度后需重跑同一 HEAD 的完整 CI。
