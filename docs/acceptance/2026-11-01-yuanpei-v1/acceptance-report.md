# 原配精材正式上线验收报告 V1.0

日期：2026-11-01（Asia/Shanghai）。执行：Codex；企业负责人/管理员/销售的本轮实操及签署尚未取得。

**结论：正式上线交付未完成。** 本轮完成只读核验及交付材料，未部署、未迁移、未写企业数据、未发送消息。不能因为 v1.4.28 候选技术门禁通过而宣布正式交付。

**2026-11-02 续查：** 负责人已决定暂不扩容、不产生扩容费用。已完成全服务器只读容量统计、候选引用与硬链接核查、19/19 独立 OCI 副本摘要比对、旧备份七项复核、当前授权/DataZone 和入口核对；无生产修改。可用 15.742340 GiB / 87%，0.993229 GiB 重复/旧构建候选加 6.861122 GiB 条件历史包仍不足以达到门槛。完整分类、风险排序和独立于容量的全部剩余事项见 [11/2 集中报告](../2026-11-02-yuanpei-capacity-plan.md)。这取代下文历史“待扩容方向决定”状态；未执行清理或正式发布。

## 1. 生产与候选身份

| 项目 | 实际结果 |
| --- | --- |
| 正式企业 | 原配精材 |
| Tenant | cmuhz51bl0000ox0rj6jluaqv，formal / active |
| CorpID | wpBti9DwAAgfIfuGKWQFjrS5xVr0N42w |
| 应用 SuiteID / 历史 AgentID | wwae11000262742fc3 / 1000002；不代表当前安装有效 |
| 域名 | https://market.zhengmu.cn |
| 当前 main | 9199211c02ec3845fa53680e0790b69322243c69 |
| 当前实际生产 | v1.4.25 |
| 当前生产应用 SHA | 90f05d763617a6e7f05beb1e4e9c393aea905716 |
| 当前生产镜像 | ghcr.io/yinuocheng123-cloud/marketclaw@sha256:329cf6b921ee4002c282fe784b271cd446f58fa827ee1b422afd6c2e7eb7b804 |
| 生产交叉证据 | 镜像 OCI labels、BUILD_ID=90f05d763617、服务器 TLS 响应 X-MarketClaw-Release=v1.4.25 |
| 本次正式发布时间 | 无，本轮没有正式发布/生产切换 |
| 唯一候选 | v1.4.28 |
| 候选应用 SHA | 9199211c02ec3845fa53680e0790b69322243c69 |
| 候选来源 | PR92 合并；annotated tag 对象 b2139ebea863b6d4d25ad96225eafcf0987e1dc6 指向上述 SHA |
| 已交付镜像摘要 | sha256:da50dd84506ad28a7346dfb19c64c32cefde146d2f4fdfaf16f43d79e0afea24 |
| 镜像 linux/amd64 manifest | sha256:6429ff158369fe6f16862b9435877ec6c96bad0c2526a9ab02a19cbec4272a33（既有交付记录） |
| 独立拉取 | 既有官方流水线真实按摘要拉取、检查 labels/BUILD_ID、迁移与启动通过；本轮重读 Job 与日志确认 |
| 本轮直接 registry 复核 | NOT_VERIFIED：本地 TLS EOF；服务器 manifest 查询 HTTPError。未绕过认证、未拉取镜像层、未重建 |
| GitHub Release 页面 | 标签存在，但 releases/tags/v1.4.28 返回 404；不把 GitHub Release 页面存在作为既有 OCI 交付证明，也未擅自创建 |
| PR93 | Open / Draft，HEAD 1ecc51d2ab773269b8a958dab9fc62e2549f1663，未合并 |

候选是**有可追溯身份和已交付镜像的候选**，不是已通过当前生产预检的可部署版本。未选择其他版本替代。

## 2. 技术门禁与 PR93 必要性

- [v1.4.28 完整 CI](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/41271156523)：9/9 Job success，无跳过。
- [v1.4.28 Release Gate](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/41271163908)：success，全部步骤成功。
- [正式镜像与独立拉取验证](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/41271582448)：构建发布和独立拉取两个 Job success。只复用，不再次触发。
- 运行列表的 head_sha 与日志 checkout 均指向候选 9199211c；独立拉取日志的 EXPECTED_DIGEST 与已交付摘要一致。接口完整运行详情后续读取遇到网络 EOF，已使用成功返回的运行列表、Job 和日志交叉核验，未伪造新运行。
- 上述属于 PASS_TEST/制品技术证据，不是原配精材业务 PASS_REAL。
- PR93 不修改候选应用运行逻辑，非原配精材业务能力的镜像前提。它修复的是既有制品复用/发布生命周期工具路径。
- main 当前 release-production.ps1 仍编排 push、打新 Tag、构建，并拒绝已有 Tag；直接重跑已存在 v1.4.28 会与不可变/构建一次要求冲突。PR93 的同名入口可消费已交付制品，但仍为未合并 Draft。
- 因而，**复用既有 v1.4.28 的正式执行工具身份仍须在最终发布确认中锁定**。不能为此擅自合并 PR93、摘取未经确认的工具或改用服务器手工命令。本轮没有执行任一部署入口。

候选与当前生产的完整差异为 53 个文件，包含 PR90 手机复制、PR91 回调/依赖安全/恢复、PR92 正式转换及对应测试记录。它不是本轮文档变化；正式批准必须覆盖该既有候选的实际差异，不能把三文件 PR93 锁修复当作全部发布范围。完整路径见 evidence.json 的 candidate.diffFromProduction。

## 3. 实际生产预检

- 2026-11-01 23:03 北京时间：根盘可用 16,459,784,192 bytes，约 15.33 GiB；使用率 87%。现行门禁要求可用至少 35 GiB 且使用率不超过 70%，**不通过**，无容量例外授权。
- 内存可用 1,935,601,664 bytes（约 1.80 GiB）；swap 已用 163,569,664 bytes；inode 使用率 14%。这是当前只读快照，不证明候选及独立恢复峰值足够。
- 11 个现有容器 healthy、restartCount=0；未停止或修改其他业务。
- PostgreSQL 16.10、数据库约 12.22 MiB；读取事务明确 transaction_read_only=on。当前完成 30 项迁移；候选有 31 项，增量为既有 PR91 通知表迁移。未执行生产迁移。
- 四个 /wecom-sidebar 入口在服务器回环 TLS、正确 Host 和有效证书下均返回 307 至 /wecom；健康 200/ok。公网外部访问在本轮工具中未完成，真实手机入口尚未验证。
- 发现容器环境字段仍保留 v1.4.6 / 58db28a…，与实际 image/BUILD_ID/响应 v1.4.25 不同。这是历史环境元数据漂移，不能据此误判真实应用版本；必须在未来候选预检核对最终解析配置，本轮未改配置。
- 旧备份目录 /opt/marketclaw/backups/1.4.25-90f05d7-predeploy-20261025T010045Z 的七项 SHA256 均一致，rollback.env/rollback.runtime.env 存在。manifest 的 restoreVerified 是历史结果，非本轮新恢复。
- 旧备份不能覆盖 10 月 25 日后的写入；本轮未创建新备份、导出客户数据或运行独立恢复。
- 现有备份记录的 N-1 为 v1.4.23 / 686d8a460a718087cdd92ffa78bf152c1742cb81，镜像 sha256:a641f9abdc2007434c8ccf4aa68c3c50009f6330882bb1d68b72c7a952297777 **本机不存在**。不能宣称当前 N-1 立即回滚就绪。
- 未来 v1.4.28 的应用回滚应保留当前 v1.4.25 镜像和独立配置，并在恢复副本验证加法迁移后兼容性。旧应用能启动不等于 AI 模型服务可用；二者都须验证。

## 4. 企业与业务资产实际结果

- 唯一正式 Tenant 与 CorpID 对应，未恢复 TENANT_001，未改变身份映射。
- 既有授权为 cancelled，cancelledAt=2026-10-28T02:17:58.645Z；1 条对应授权。历史授权尝试 4 条 exchanged、1 条 completed，不代表 5 个有效安装，全部保留。
- 本轮使用既有服务商凭据只读调用官方授权详情，suite token 返回成功，get_auth_info 返回 40084。未把错误码扩写为未经官方确认的具体根因；现有官方授权有效性不能通过。
- 未请求企业访问令牌，不使用已取消授权读取客户消息；未扫码、未新建应用、未生成新授权订单。
- 4 个现有账号：1 admin、3 sales，均 enabled 且统一身份存在；2 个企微员工绑定均匹配 Tenant/CorpID、角色 sales，未把 CorpID 当 UserID。账号存在不等于本轮真实登录通过。
- 6 类客户、8 标签、7 阶段、12 条规则、20 个 published 销售武器均存在，20 项 contentJson.operationConfig 内的 whole_wood_v1 / 1.0 标记一致。BusinessPack 有 1 条启用的“原配精材基础资料”；revision/lifecycle/configJson 为空，经营模板分布在已有业务表，不据此重复初始化。
- 知识总数 34、均 imported；批准的 29 条基线与仓库批准文本逐条 SHA256 完全相同，另外 5 条既有知识保留。没有改工艺口径或自动发布待确认知识。
- 现有客户 5 个，其中 4 个关联阶段；正式 BattleRecord 1 条，跟进草稿 1 条。本轮不新增或修改客户/记录。
- DataZone programId、modelAbilityId、privateKeys 均缺；真实通知、建议结果、发送记录均为 0。历史 48002 不冒充本轮新响应；本轮未在取消授权下继续尝试。
- 许可数量、员工激活及到期未取得当前官方明细；历史“已购买/已激活”不可代替本轮核验。不重复购买。
- 控制台操作停止原因：Windows Computer Use 无法可靠确定当前 URL，安全终止；没有改用其他浏览器控制方式绕过限制。无新增官方登录、授权或收费动作。

### 同日既有官方记录的复用（非本轮新控制台操作）

- 原始记录 2026-11-01 00:27—01:15 北京时间：准确 CorpID 匹配的企业显示“已认证”“暂未授权应用”；完整 3 家测试企业名单未列出原配精材。不依据 ww/wp 字符串不同推断身份。
- 已有专业版 365 天应用服务订单，状态“已支付”、方式“免支付”；官方掩码企业 ID 与本正式 CorpID 映射、权益开始/结束仍未验证。不能据此重复购单，也不能把订单状态当作接口许可激活或现金到账。订单编号、金额、创建人和内部截图未纳入本提交。
- 同日业务根因记录及实际 v1.4.25 源码一致：历史 test_ 绑定保护会阻止无验证浏览器绑定的新授权完成；4 条 exchanged 不等于有效正式安装。PR92 候选已增加受控正式转换，但尚未部署。禁止删除历史保护或重放旧码修复。
- 历史控制台输出曾有凭据脱敏遗漏，已有专门审计指出实际访问/共享范围尚有未知；本轮不复述凭据、未发现新的实际外泄证据，不盲目轮换。若发现未授权访问或公开传播，按既有审计条件阻止相关上线并协调受控轮换。

## 5. 正式企业验收表

| 验收项目 | 状态 | 本轮实际证据 / 尚缺结果 |
| --- | --- | --- |
| 企业身份 | PASS_REAL | 正式 Tenant、名称、CorpID 只读核验正确 |
| 企业授权 | NOT_VERIFIED | 本地 cancelled；官方详情错误 40084，未取得当前有效安装证据 |
| 企业账号 | NOT_VERIFIED | 账号/绑定存在且一致；管理员、销售真实登录未执行 |
| 企业经营配置 | PASS_REAL | 6/8/7/12/20 及现有数据读取核对；编辑/保存权限另待真实验收 |
| 企业知识 | NOT_VERIFIED | 29/29 基线保留已确认；实际检索和建议引用未验 |
| 客户经营 | NOT_VERIFIED | 5 客户、1 正式跟进记录保留；实际客户分层/跟进操作未验 |
| 企微入口 | NOT_VERIFIED | 四入口路由可达；控制台配置及手机逐一操作未验 |
| 手机登录 | NOT_VERIFIED | 免邮箱密码真实操作未执行；出现邮箱密码页必须判失败 |
| 客户上下文 | NOT_VERIFIED | 本轮未真实切客验证 |
| DataZone | NOT_VERIFIED | 配置缺失、通知/结果 0；真实读取/解密/关联未验 |
| AI 建议 | NOT_VERIFIED | 未以真实会话验证建议和知识依据 |
| 消息发送 | NOT_VERIFIED | 未获具体客户/内容发送确认，未真实发送 |
| 执行留痕 | NOT_VERIFIED | 旧记录存在；本轮真实确认、发送、跟进回查未验 |
| 数据隔离 | PASS_TEST | 候选既有 CI 隔离测试通过；真实角色/企业访问验证未完成 |
| 回滚及备份 | NOT_VERIFIED | 旧备份校验通过；新独立恢复、旧 N-1 补齐和候选兼容性演练未完成 |
| 管理员与销售培训 | NOT_VERIFIED | 材料完成，未发生培训/回讲 |
| 首周与 14 天复盘 | NOT_VERIFIED | T0 未成立，未虚构使用记录 |
| 正式交付签署 | NOT_VERIFIED | BLOCKED_OWNER_ACCEPTANCE_MISSING |

PASS_REAL 均严格限定表内实际操作范围，不表示整项相关的所有权限和流程均通过。

## 6. 唯一最终发布确认记录（待形成，不构成批准）

- APPROVAL_STATUS=NOT_APPROVED；PRODUCTION_DEPLOY_PERMISSION=NONE_FOR_EXECUTION。
- 本轮总体授权覆盖只读核验与企业交付推进；尚未批准本条精确目标的生产切换。
- 候选固定：v1.4.28 / 9199211c02ec3845fa53680e0790b69322243c69 / sha256:da50dd84506ad28a7346dfb19c64c32cefde146d2f4fdfaf16f43d79e0afea24。
- 发布工具 commit：待决定；PR93 的 1ecc51d2… 仅是待确认工具来源，不自动成为应用 SHA 或已合并代码。
- CHANGE_SCOPE：未来仅在上述候选及审定工具范围执行；本轮只读及文档，不改应用权限、Schema、生产 Compose、代码或企业经营数据。
- DATABASE_CHANGE：本轮 NONE；候选继承的单个 ADD ONLY 通知表迁移需要单独审定与隔离恢复演练，尚未执行或批准具体生产迁移。
- 容量 FAIL；当前 registry 独立复核 NOT_VERIFIED；新备份/独立恢复 NOT_RUN；候选环境 NOT_RUN；应用/AI 回滚 NOT_VERIFIED。
- 最终发布确认人、批准时间、执行窗口、精确 runner SHA、备份/恢复证据、候选验收证据、回滚证据：全部待补。
- 只有上述证据齐备后才向负责人提交最终一次确认；当前不请求跳过预检的部署批准。
- 数据恢复、历史资产删除、许可收费、扩大企业授权及客户发送均不包含在本记录的默认批准范围。

## 7. 管理员一次性清单与后续条件

详见 [管理员操作手册](../../operations/YUANPEI_ADMIN_MANUAL_V1.md) 的集中清单。本轮不要求立即重复扫码：先解决容量和正式发布路径，完成真实回调检查，再核对官方现有安装/取消/正式转换状态。许可、DataZone 审核/权限、员工范围集中一次核验，有效配置直接复用。

下一家企业前提：已有可部署且已验证的正式应用/工具、足够容量、新备份恢复和回滚、唯一正式 Tenant/CorpID、管理员和销售名单、已核实许可、批准业务模板与企业独立知识、有效官方授权/DataZone 能力、手机真实客户验收及培训安排。不复制原配精材身份、数据、密钥或未经批准的工艺知识。

## 8. 证据、交付与追踪

### 23:26—23:29 补充核验与待决策事项

1. **可信发布元数据已补齐。** 通过 GitHub 连接器取得正式构建 run 41271582448 的元数据 artifact 13070185047（726 bytes，未过期），下载 ZIP 的 SHA256 与 GitHub 返回的 f2f4671185dbbb88901a785c8206123413140d5c1f643e4167e4f1e62ef3ab51 完全一致。唯一 release-build.json 的 v1.4.28、9199211c… 和 da50dd84… 镜像摘要均与本报告准确目标一致。只取回小型元数据，没有重新构建或拉取镜像层；当前 registry 直接访问缺项仍单独保留。
2. **回滚归档来源存在且已验证。** 现存 /opt/marketclaw/release-artifacts/1.4.23-686d8a46/marketclaw-v1.4.23-686d8a460a718087cdd92ffa78bf152c1742cb81.tar 为 335,738,368 bytes，SHA256=fd01311b84c8bf2457bdfe9c5a2831535840b572eaff0f0b772eafebdd548fc5，与原交付 metadata 一致。内部 OCI descriptor a641f9ab… 与备份记录的 N-1 镜像一致，配置内版本/SHA 为 v1.4.23/686d8a46…；各读取 descriptor 的哈希独立匹配。未加载镜像、未启动旧应用、未恢复数据库。因此修正为“Docker 中缺镜像，但有已核验的原始恢复归档”，仍不是回滚演练通过。
3. **容量缺口不能仅靠已盘点的发布包清理解决。** 新快照可用 15.4177 GiB、使用率 87%，距离 35 GiB 至少差 19.5823 GiB。MarketClaw 发布目录全部占用约 11.3431 GiB，备份约 0.4220 GiB；其中包含现役配置、N/N-1 恢复归档和必要证据，不是可删清单。Docker 报告 images/containers/build cache 的可回收空间均为 0；卷不能按 reclaimable 自动删除。本轮未删除任何资产，也未把共享 Docker 总量算作 MarketClaw 可清理量。
4. **待负责人范围决定：是否评估现有系统盘 120→180 GiB。** 当前物理盘 120 GiB、根分区 ext4、内核 5.15，既有 growpart/resize2fs 工具存在；仅做可行性线索，不代表已证明可无影响扩容。华为云说明云盘扩容后还需扩分区和文件系统，[官方操作说明](https://support.huaweicloud.com/usermanual-evs/evs_01_0109.html)。该盘由其他业务共用，需准确云盘身份/报价、共享业务保护与恢复方案、执行窗口齐备后另行确认；本轮不购买、不制作收费快照、不扩盘、不运行扩分区命令。180 GiB 只是待评估方案，不是已批准容量，也不把块容量增量直接当作可用空间实测值。
5. 11/1 当时的范围决定为 PENDING_USER_RESPONSE；11/2 已收到负责人明确决定：暂不扩容、零扩容费用，改做只读容量恢复方案。最新证据与完整剩余事项见本报告顶部链接。当前不请求绕过预检的最终发布批准，其他官方管理员核验和真实手机业务验收仍待完成。

- [脱敏机器证据](evidence.json)；本地原始只读结果保存在工作区 docs/acceptance/yuanpei-v1-*.json，仅输出计数/状态/哈希，不含凭据或客户正文。
- [唯一 SOP / Master](../../../marketclaw_master.md)；[管理员手册](../../operations/YUANPEI_ADMIN_MANUAL_V1.md)；[销售手册](../../operations/YUANPEI_SALES_MANUAL_V1.md)；[问题清单](../../operations/ENTERPRISE_ONBOARDING_ISSUES_V1.md)。
- 本轮不启动 Docker/WSL/本地数据库，不构建官方镜像。只读进程已退出，无常驻临时服务。
- UNIQUE_GOAL=原配精材正式上线及可复制 SOP；DEVIATION_VALUE=0；DEVIATION_STATUS=授权边界内。
- GOAL_PROGRESS=只读核验及五项材料完成，真实交付未完成；PROGRESS_DELTA=确认正式候选、资产保留及容量/授权/DataZone/回滚阻断。
- 已完成=只读核验、证据与操作材料；BLOCKER=上述生产预检及真实官方/人员验收缺项；NEXT_SINGLE_ACTION=审阅 11/2 不扩容方案与集中剩余事项，当前不清理、不切换生产。
