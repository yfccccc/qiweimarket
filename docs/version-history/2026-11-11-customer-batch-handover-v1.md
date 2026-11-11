# CUSTOMER_BATCH_HANDOVER_V1

2026-11-11 / Codex / 本地隔离验收通过，独立 Draft PR 交付。

以 main `54d0bf8cd7f065847394150aba3ab5ab0df16a4a` 为基线。客户管理页和驾驶舱增加批量分配入口，支持按现有负责人、来源、标签和阶段筛选、跨页勾选、全选筛选范围、未分配认领和确认前预览。

CHANGE_SCOPE：独立企业管理员 API 用现有登录身份和企业范围计算客户清单，预览签名绑定操作者、接收成员、选择范围和负责人版本。提交在可序列化事务中锁定成员与客户行，再核对范围、负责人和版本。沿用 `Customer.ownerUserId`、`Customer.assignmentVersion`、`CustomerHandover`，每位实际交接的客户增加一个版本和一条历史。批次重试使用同一请求标识，版本或范围不一致返回冲突客户，整批回滚。

DATABASE_CHANGE=NONE。客户共享查看、历史跟进人及时间、建档人、草稿、企微绑定和外部联系人关联沿用原规则。正式认证、依赖、部署配置和 DataZone 不变。生产未写入。

验收使用原生本地 PostgreSQL 和 Edge 1440px / 390px。真实 HTTP 与数据库专项、客户经营／今日待办／客户建议回归、TypeScript 与 Webpack 构建通过。证据见[本轮验收](../acceptance/2026-11-11-customer-batch-handover/README.md)。批量操作最多 1,000 位，超限时明确提示缩小范围。单独回退本 PR 可撤下批量入口和 API，既有客户交接历史由原页面继续读取。

## Related Versions

- `2026-11-10-v1433-production`（运维分支原始记录），确认当前主线生产源码身份，保留 P0 修复和现有部署记录。
- [CONVERSATION_WRITE_AUTHORIZATION_P0](2026-11-10-conversation-write-authorization.md)，复用服务端认证与租户隔离要求，保留会话权限修复。
- [UNIFIED_CUSTOMER_RELEASE_V1432](2026-11-09-unified-customer-release.md)，保留已验收驾驶舱、记录查询、快速分页与导出。
- [CUSTOMER_OPERATIONS_V1_GITHUB_DELIVERY](2026-11-09-customer-operations-github-delivery.md)，保持现有经营范围和指标，证据随独立 Draft PR 交付。
- [CUSTOMER_OPERATIONS_PAGINATION](2026-11-09-customer-operations-pagination.md)，复用 10 条页长，批量全选覆盖筛选范围的所有页。
- [CUSTOMER_HANDOVER_LOCAL_20261022](2026-10-22-customer-handover-local.md)，复用单客户交接的负责人、并发版本和历史事实。

原配精材前一轮只读对账确认 5 位未分配客户，其中 1 位为验收档案，有两组疑似重复档案。两条企微关联均有效，均有共同跟进员工。没有据此指定负责人或合并档案。负责人验收前保持 Draft。PRODUCTION_DEPLOY_PERMISSION=NONE。
