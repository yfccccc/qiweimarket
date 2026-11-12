# 2026-11-12 企业自助开通与三档知识回复候选

基线为 PR108 的 880f66d1a6e56ed2c54c2562a98b1d8e234968af；当前开发分支 codex/enterprise-self-service-v1。生产保持 v1.4.33 / 54d0bf8cd7f065847394150aba3ab5ab0df16a4a。本轮没有正式发布、部署、授权扩展或程序上传。

新增企业管理员扫码入口和服务端目标绑定、企业隔离加密运行配置、单次自动配置保护、增量知识与逐档真实引用。统一工具栏和既有客户经营继续复用。原配精材应用会话数据权限官方查询成功；会话授权员工为0、知识权限及生产绑定仍缺，准确 ProgramID / 模型 / 正式应用版本仍未知。

本地真实管理员登录、HTTP权限拒绝、390px页面和独立PostgreSQL事务验证已完成；腾讯响应模拟与真实官方只读证据严格区分。完整结果与 CHANGE_SCOPE 见 [本轮验收](../acceptance/2026-11-12-enterprise-self-service/README.md)。配置映射见 [运行说明](../operations/DATAZONE_SELF_SERVICE_CONFIGURATION.md)。只有新增 WecomDataZoneRuntime 表，ADD ONLY；生产迁移未执行。缺少真实手机端到端与业务方验收，BLOCKED_OWNER_ACCEPTANCE_MISSING。

## Related Versions

- [回调与知识审计](2026-11-11-callback-datazone-audit.md)：复用 PR108 的接收方解析和检索修复，不重复开发。
- [手机消息闭环](2026-11-11-datazone-mobile-reply-loop.md)：沿用只读证据与真实数据验收边界，更新48002已解除后的真实缺项。
- [原配客户基础](2026-11-11-yuanpei-customer-foundation-v1.md)、[客户批量交接](2026-11-11-customer-batch-handover-v1.md)：保持原入口、当前客户识别及客户经营功能。
- [现有企业绑定](2026-10-09-wecom-existing-tenant-binding-v1.md)：企业目标仅来自服务端，冲突不覆盖，不新增影子企业来绕过旧绑定。
- [已安装授权交接](2026-11-07-installed-authorization-handoff.md)：现有企业不重装，管理员身份不得猜测。
- [专区闭环](2026-10-11-wecom-datazone-v1410-closure.md)、[运行版本](2026-10-14-datazone-runtime-v1417.md)：保留租户/员工/客户精确范围、事件TTL、任务去重及无自动发送。
- [三档手机回复](2026-10-11-mobile-reply-levels-restored.md)、[知识召回](2026-10-16-knowledge-relevance-ranking.md)、[事实忠实性](2026-10-16-reply-fact-fidelity.md)：三档具有内容差异，每档依据独立校验，不夸大无依据输出。

UNIQUE_GOAL=企业自助开通和真实消息智能回复；DEVIATION_VALUE=0；DEVIATION_STATUS=范围内；GOAL_PROGRESS=本地候选完成，外部真实链路待授权和精确绑定；PROGRESS_DELTA=自动配置与增量知识候选已验证；已完成=本地和只读证据；BLOCKER=成员范围0/知识权限/正式程序绑定/真实手机验收；NEXT_SINGLE_ACTION=候选GitHub CI。

## GitHub 候选与收尾修正（2026-11-12 12:20 CST）

[Draft PR109](https://github.com/yinuocheng123-cloud/qiweimarket/pull/109) 已创建，依赖 PR108，保持未合并。应用和专区程序源码冻结于 fdcb2469f9217312756825b96a41f8671d7ad500；精确范围清单现为 82 文件。首轮 head 4d439b5756706b348677d0731259e79735d4fe5c 的 [主 CI](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/43151665047) 成功；[Release Gate](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/43151665078) 停在统一身份数据库测试。

本地复现：11 项身份业务断言全部通过，但收尾删除测试授权时被新增 WecomDataZoneRuntime_auth_fkey 阻止（P2003）。只修改统一身份与现有企业绑定测试的 Suite 限定清理顺序，先删本测试运行配置，再删本测试授权；未放宽外键、业务断言或运行代码。修复后统一身份完整退出 0，现有企业绑定 8 项在独立空合成库通过，范围检查 42 项通过。现有绑定测试首次在非空任务库触发总企业数断言，改用空库后保持原断言通过。最终头的 CI 结果以 PR 检查与唯一 Master 为准。

12:12 CST 新生产只读快照仍为 v1.4.33 / 54d0bf8c，healthy，运行镜像及 RepoDigest 不变；受保护文件和容器缺少 WECOM_DATAZONE_CORPS_JSON，原配精材通知与回复结果均 0。未重复权限 API、未消费真实聊天、未写生产。候选尚无正式发布镜像 Digest，不能把生产 Digest 充当候选制品。
