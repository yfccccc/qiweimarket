# V112_RELEASE_PREPARATION

- 日期：2026-09-15；状态：IN_PROGRESS；分支：codex/admin-console-v1.1.2。
- 实时 main 基线：1525c6bdef47e73af5b64138e551ade33a8ebc42。
- 唯一目标：已锁定管理后台 UI 的正式发布准备与固定镜像验收；不部署。
- 负责人视觉验收已明确 PASS；前序记录中的视觉待确认状态被本条更新，固定制品验收仍独立进行。
- 改动：仅已批准 UI 及其必要的测试路径/文案同步，逐项发布范围清单与 v1.1.1 相对差异约束；正式运行安全逻辑不变。
- 结果：准备中；最终 CI、合并身份、镜像与制品验收以验收记录的实际执行结果为准，不推定 PASS。
- 风险/停止条件：出现范围越界、未获准业务或安全逻辑变化、新 CI 失败、制品身份不一致立即停止；不修改生产、不删除旧版本。
- 回滚：未合并阶段保留候选分支；生产 v1.1.1 与已有回滚资产不变。

## Related Versions 与已读记录

- ADMIN_CONSOLE_V112（最近）：保留已验收四页布局、知识入口、身份来源及文案收口；更新负责人视觉通过事实。
- ENTERPRISE_KNOWLEDGE_MVP_V1（最近，前序已读）：冻结现有知识模型、上传/检索/引用、开关和 tenant 语义。
- WECOM_THIRD_PARTY_FIRST_AUTH_V1（最近，前序已读）：不修改认证与企微功能。
- MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1、SALES_ASSISTANT_POLISH_V1（前序已读）：保留销售核心流程及人工发送边界。
- STABLE_RELEASE_TAG_COMPATIBILITY_V1（本轮读取）：已有正式标签/镜像构建流程可直接复用；范围清单须逐项、不使用通配符，保留负向范围检查。

详见 [发布准备记录](../acceptance/2026-09-15-v112-release-preparation.md)。
