# CUSTOMER_OPERATIONS_V1_GITHUB_DELIVERY

2026-11-09 / Codex / OWNER_ACCEPTED_GITHUB_DELIVERY_AUTHORIZED.

负责人已确认本产品所有本地验收，并明确授权提交、推送和创建独立Draft PR关联Issue103；不合并、不发布、不部署。交付基线main6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4，分支codex/customer-operations-export-v1。PR102 faa72efabc76e2ea485be3a00cd697a730373c6b保持原样。

交付完整七指标驾驶舱、客户筛选/团队、正式记录查询/详情、两级Excel、第三轮UI/快速分页、test身份入口及必要证据。仅新增已批准旧文案修正。DATABASE_CHANGE=NONE；schema/企业权限框架/DataZone/正式认证/依赖/部署未改。本机Next生成配置仅保留本地不提交。

必要CI适配：本项目独立候选v1.0.0-customer-operations-v1-test，精确文件manifest和负向测试；旧profile文件/规则冻结。原构建、类型、安全和业务CI继续运行，本分支用专属PostgreSQL客户经营回归替代不相关旧发布镜像门禁。数据库脚本修正两处旧页长测试假设，保留全部原业务断言。没有新的产品设计、依赖或架构。

既有有效结果：初始7组数据库/6组浏览器；第三轮9组及4种宽度；分页4组及25条完整导出一致；本轮10个身份/事实/越权测试通过。新范围检查与实际远程run结果以PR和唯一Master后续记录为准。源码和证据精确范围见scripts/customer-operations-release-scope.json；完整说明见../acceptance/2026-11-09-customer-operations/github-delivery/README.md。

Related Versions（原始记录已读）：pagination（最终快速翻页必须交付）；ui-round3（最终视觉和共享布局）；ui-round2（10条分页和详情）；test-login（隔离test会话、正式登录不变）；export-v1（统计、权限、真实XLSX和初始验收）。不借用PR102实现或其范围。

回退基线为本分支父提交；保留原本地预览和生成配置、合成数据库及唯一验收证据。独立Draft PR等待后续合并/部署决定；PRODUCTION_DEPLOY_PERMISSION=NONE。无密码/密钥/会话或本地数据库入库。

云端首轮验收：构建、类型、lint、安全及客户经营数据库回归通过；认证脚本被已移除的旧首页 `<dt>AI 服务</dt>` 展示断言阻断。最小修复仅将该断言改为检查驾驶舱 AI 运营入口及共用 AI 服务导航；正式认证/生产测试模式拒绝/真实 HTTP 权限断言全部保留。独立精确范围增加该测试文件，总计190文件，修复后以最终HEAD的CI为准。
