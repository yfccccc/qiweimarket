# v1.4.30 独立预览及生产切换确认

2026-11-07 19:56 北京时间；执行人 Codex。状态：PREVIEW_VERIFIED / PRODUCTION_SWITCH_NOT_APPROVED。

## 已完成的准确目标

- PR98 已合并：https://github.com/yinuocheng123-cloud/qiweimarket/pull/98 。负责人批准候选 `c3ad1b5f73878eaa89f2bb72c5a127ebb262ad85` 与合并 SHA `c7b0ba4538904d3e6e090b0b36ee9e287b74d82a` 的 Git tree 完全一致。
- 版本/Tag：`v1.4.30`；BUILD_ID：`c7b0ba453890`。
- 官方 registry index：`sha256:230cf82e6182e3377bfc3d73487305c813e64510e9fd91c44ba6611b3239ff7b`。
- Linux/amd64 平台 manifest / 服务器实际本地 image ID：`sha256:6ac75b66d9ad93a30078b3fca4bfaa1c2bf628e0da76c5f9c9d69f5855daf039`。
- Config digest：`sha256:fca1086b6de0d98be7d73a3a5a8311ab985f46b4c3e61aad23a1a024681b27db`。不把平台 manifest、config 和 registry index 混为一个值。
- 正式 TAR SHA-256：`7909267ff076bdfd4187a12c8d0b31fa3770320cbe3e798f6efd473af99d9bd6`；ZIP SHA-256：`1750535171da8782be62889705866b5123096f50b97c32daad8dfa5ed06bf3a2`。按已有 release-formal-slot.sh 离线契约校验了归档、平台 descriptor、镜像身份及 BUILD_ID。
- [正式构建与独立验证](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/42367879844) 两个 job 成功。复用最终候选 CI 9/9 与 Release Gate，不重新构建或重跑已有回归。

## 独立预览的真实结果

源代码位于 `/opt/marketclaw/preview/pr98-c3ad1b5-20261107/source`，是指定 c3ad1b5 的精确 Git archive。服务器没有可复用构建缓存，可用内存约1.21 GiB；因同代码正式制品刚完成，复用该制品，没有重复服务器构建。

`marketclaw-pr98-preview-app`、`marketclaw-pr98-preview-caddy`、`marketclaw-pr98-preview-postgres` 均 healthy、重启计数0。独立 internal 网络、tmpfs 合成数据库、无生产卷或数据库连接、无真实腾讯凭据。内部网络不发布宿主端口；通过 SSH 隧道访问私有 Caddy `172.19.0.4:8080`，没有修改 Docker/Nginx 全局配置。临时本机隧道和 Edge 已关闭，三个隔离预览容器保留待切换确认；仅本轮临时合成资源可在结束时清理。

正式镜像在该隔离环境完成31项迁移。真实 Edge 的5项预览检查 PASS_TEST：登录、企业代管和核验页展示、无身份核验不得恢复、缺少真实凭据拒绝启动核验、匿名确认被拒绝。[手机宽度截图](2026-11-07-v1430-server-preview-mobile.png)，[脱敏实测记录](2026-11-07-v1430-server-preview-evidence.json)。没有真实腾讯 OAuth，没有手机企业微信验收。合成库授权/尝试/员工绑定均为0。

检查中保留的失败事实：internal 网络的宿主映射不可达，改用既有 SSH 到私有地址；首次页面 networkidle 等待超时，改为明确回环地址与可见标题；独立 API 测试客户端未传递浏览器 Secure Cookie，改用真实浏览器同源操作；匿名请求实际由 proxy.ts 提前返回401，而非路由403，按现有明确契约核验。未修改应用、安全规则或产品测试预期。

## 当前生产及回滚保护

- 主机 instanceId `665f5c30-fa77-4a19-90be-e078c3203a32`，`root@123.60.14.103`，域名 `https://market.zhengmu.cn`。
- 生产仍为 v1.4.29 / `f641be5ab6a0de74b2572ce7b72044d5426457a5` / BUILD_ID `f641be5ab6a0` / Digest `sha256:256830874d0ed4e4cc229b420b5f2e6ee209ac888bcecefd8c4cb59d17093c97`。三个生产服务 healthy，全部11个原有运行容器的 ID、镜像、启动时间及重启次数保持不变。
- 当前活动端口3254、候选端口3255。回滚标签 `marketclaw-rollback:v1.4.29-f641be5ab6a0` 已验证；9份配置及启动/网络/卷映射位于独立目录的 production-protection（0700/0600）。索引 SHA-256 `bc1e2bcc0e8f5dc3f3500356f51bd352b62623dc5c4d7097e1d8de0b0e20df6c`，9份配置摘要通过。
- 原有备份及恢复资产保留；历史服务器备份 `1.4.29-f641be5-predeploy-20261107T025741Z` 校验通过且已有恢复记录。本轮未导出生产数据库。生产切换脚本仍须完成当次必要备份/校验，失败即停止；C盘不得落明文备份。
- CHANGE_SCOPE：仅部署已批准PR98运行代码；普通员工登录、数据库结构、依赖及业务数据不改。DATABASE_CHANGE：无schema/迁移差异；不得在部署时执行授权恢复或改active。

## 动态空间与尚未满足的切换条件

镜像实际根文件系统1,077,235,712 bytes；Docker报告1,057,103,307 bytes。加载阶段每秒采样最大磁盘增长1,818,509,312 bytes，最小可用12,829,966,336 bytes。19:56最新可用12,830,375,936 bytes（约11.95 GiB），df使用率90%；预览完成后可用内存1,133,424,640 bytes，空闲Swap4,210,298,880 bytes，inode充足。

隔离预览资源门禁已通过。**生产门禁尚未通过批准阶段**：默认35GiB/70%不满足，旧v1.4.29例外不得复用。拟定本次剩余操作保守上限：归档/制品1.25GiB、展开1.25GiB、备份0.125GiB、恢复0.125GiB、WAL0.25GiB、启动临时0.5GiB，组件合计3.5GiB；现有监督器还额外计入压缩/展开暂存2.5GiB，因此操作总需求6GiB，加4GiB保留余量，**总计10GiB**。此前7.5GiB遗漏了监督器的额外暂存计数，已按实际代码纠正，未放宽计算。当前约11.95GiB可覆盖该预算，剩余约1.95GiB额外余量。以上是保守预算，不冒充实测切换峰值。执行前及过程中仍须实测并拒绝超预算。

既有容量监督脚本绑定v1.4.29且只接受registry参数；本地最小适配锁定本文件精确v1.4.30身份，并允许既有正式脚本支持的精确私有离线归档/校验文件对。原归档SHA、平台身份验证、一次性批准、动态监督及回滚规则不变。14项针对性回归通过；代码尚未部署，仍需云端门禁。不是扩大默认门槛。旧候选槽还存在两个退出容器，尚未删除：

- `marketclaw-v146-58db28a-app-1`：`d702c3bf60fadfd6c7e36c7bdc631b6047735d1d08a07ef9ee8e631e5894cfa0`。
- `marketclaw-v146-58db28a-caddy-1`：`90afe93b259468bbe735c92f9189b1f85c7fcc1b2864b255a3875b55bcb6bb55`。

## 唯一待确认的限定生产操作

请负责人确认本文件精确版本的一次性生产切换范围：仅本次容量例外及必要目标绑定适配；只移除上述两个已退出候选容器本体，不删除其卷、镜像或数据；复用已验证本地制品，完成当次备份/恢复检查和动态预算后启动3255候选；验证通过后仅切换MarketClaw入口。其他业务服务不停止、不修改。

窗口在批准且前置具备后记录，最多两小时、一次执行，结束/失败即失效。不得绕过失败门禁。无新运行代码或重复构建。出现异常，使用原v1.4.29镜像及已保存配置，将MarketClaw入口回到已验证3254；不恢复旧数据库覆盖新记录。

本确认不代替原配精材真实管理员 OAuth 和明确恢复确认。部署后仍须由本人完成该步骤，之后才允许受控事务；不得把当前腾讯已安装、预览通过或get_auth_info成功当成正式恢复完成。

NEXT_SINGLE_ACTION：负责人确认上述精确生产切换范围；当前未切换，原配精材正式恢复与手机四入口仍NOT_VERIFIED。

## 门禁及只读状态补充（20:16北京时间）

Draft PR99 工具提交 `284f7ac34d0da24249479cfc989c11f1432ad95d` 的CI42371181056为9/9成功，Release Gate42371181033成功且无跳过步骤。完整36项范围回归通过；首次云端旧版本断言失败及修正均保留在版本记录。应用代码/正式镜像不变；PR99未合并，不代表生产批准。

最后只读六个生产/预览容器均healthy、重启0；当前可用13,036,773,376 bytes，空闲inode6,685,139，相对10GiB预算余量约2.14GiB。此前19:56实测保持为历史事实。无正式切换、新备份、授权恢复或其他业务变更；当次备份恢复和动态门禁仍须在获批后的真实执行中完成。
