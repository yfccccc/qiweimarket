# PR115_CUSTOMER_LOOP_PRE_RELEASE_20261123

日期 2026-11-23。状态为独立预发布候选。业务提交 `e1687f4214718fd3a186f1e8772676ac1cd8c11d`，现网对照 `v1.4.33 / 54d0bf8cd7f065847394150aba3ab5ab0df16a4a`，正式回滚保留 `v1.4.31 / c750f9e2ec62d037587dda34680777576f67f561`。

目标是在不合并的情况下为 #115 登记精确范围，经现有 CI 和 Release Gate 确认后构建一个可独立拉取的固定预发布镜像。发布配置锁定生产对照、已通过浏览器的业务提交和每一个路径，已有候选表与规则继续适用。依赖只包含业务提交已验收的 Next.js 16.4.6 安全更新。

复用现有发布镜像和独立拉取流程。独立 runner 只使用回环端口、临时 PostgreSQL 和合成角色，从镜像完成启动、正式登录、分配、销售跟进、计划及后台同一记录。生产主机仅使用只读核对，正式切换、合并和正式标签仍待单独授权。

DATABASE_CHANGE=NONE。候选、现网和回滚的 Prisma 目录一致。暂存预发布只在空的合成库应用既有迁移。正式切换前须核对当时备份及恢复，并保留切换前活跃镜像和正式回滚资产。

首轮 Release Gate 在已有 FAQ 测试缺失企业阶段和已确认历史夹具时失败。补齐这两项测试替身及跟进计划控件的旧测试替身，保留原断言及所有运行时输入。

## Related Versions

- [FOLLOWUP_CONFIRMATION_CORRECTIONS_20261123](2026-11-23-followup-confirmation-corrections.md)，最近业务验收。固定已确认动作、客户反馈及计划重试结果。
- [CUSTOMER_OPERATIONS_LOOP_20261122](2026-11-22-customer-operations-loop.md)，最近闭环交付。复用合成分配、个人待办、后台回查和租户边界。
- [WECOM_CALLBACK_ACK_RECOVERY](2026-10-28-wecom-callback-ack-recovery.md)，最近版本索引记录。采用已有独立精确候选模式，保留祖先检查、运行输入冻结和负向断言。
- [WECOM_UNIFIED_ENTRY_V1_LOCAL](2026-11-09-wecom-unified-entry-v1.md)及[统一交付](2026-11-09-unified-customer-release.md)，参考现有 CI 精确范围与独立容器验证，保留旧测试版本。
- [WECOM_ADMIN_PHONE_HANDOFF](2026-11-07-admin-phone-handoff.md)，确认正式回滚资产的版本历史和原有切换确认边界。

以上原始版本已读取。实际检查运行和候选摘要记录于本次上线确认单。
