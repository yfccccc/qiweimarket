# YUANPEI_CURRENT_REPLY_GATE_20261124

2026-11-24 北京时间。本机发布登记分支 codex/yuanpei-v4-gate-846565f，门禁测试标识 v1.4.39-yuanpei-current-reply-test。

生产基线为 35c7697944395ad94fd582f8273906c07109ea3c。应用源码与预发布验收固定提交 846565f6ff4d593badcfc7f768477beef120393b 精确一致。默认历史门禁和 PR115 清单拒绝这一候选，现按既有机制单独登记基线、固定应用和逐文件差异。

保护原有 CI、Release Gate 及其余候选选择。新登记仅在同仓分支触发，保留祖先、源码不变、范围及锁文件约束，并运行数据回调与 RSA 专项回归。DATABASE_CHANGE=NONE。未修改应用代码、依赖、部署脚本、官方标签或生产。

GitHub 分支推送、正式云端门禁和制品尚待完成。正式试点资格还取决于原配精材登记、授权、RSA 和手机验收。恢复锚点保留现网 v1.4.38。没有云端通过证据时不使用这一登记替代门禁。

## Related Versions

- [YUANPEI_RSA_REGISTRATION_GUARD_20261124](2026-11-24-yuanpei-rsa-registration-guard.md)。沿用已通过的企业与消息版本拦截和零新增任务结论。
- [YUANPEI_V4_ON_V1438_20261123](2026-11-23-yuanpei-v4-on-v1438.md)。保留同入口、单人边界和 v4 应用源。
- [PR115_CUSTOMER_LOOP_PRE_RELEASE_20261123](2026-11-23-pr115-pre-release.md)。沿用精确源码、范围与独立云端门禁，历史配置保持原样。
