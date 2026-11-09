# UNIFIED_CUSTOMER_RELEASE_V1432

2026-11-09 / Codex / INTEGRATION_VALIDATION_IN_PROGRESS.

唯一目标：正常 merge 整合负责人已验收的 PR102 和 PR104，完成统一 GitHub 交付、适用容器验证和生产准备；实际生产切换等待一次最终明确确认。无新产品设计。

基线 main=6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4。固定父提交 faa72efabc76e2ea485be3a00cd697a730373c6b、5b2b1b842acc71e41ead8e7b62ecf28c60611475；整合运行代码冻结于双亲 merge 9c8107cea3a79b76e3b4e2024c551bd753155624。复用原干净 unified-entry-ci 检出，分支 codex/unified-customer-release-v1432，未复制项目或依赖。

CHANGE_SCOPE：保留两项全部功能及证据；工作流与版本索引冲突按两边有效配置合并。独立候选 v1.4.32-integration-test 使用现有精确范围机制，新增完整路径清单及负向测试；不放宽任何旧 profile。现有完整 Release Gate 增加客户经营跨模块回归，实际 Docker 构建、Compose、正式认证及现有数据库容器验收全部执行；不分别重跑两套旧版本发布流程。正式制品拟为 v1.4.32，合并后复用现有 release-image 工作流生成一次并固定 digest，不在服务器构建。

DATABASE_CHANGE=NONE：schema/迁移、正式认证、企业授权、员工绑定、DataZone、依赖锁、部署脚本不变。package.json 精确保留 PR102 的已验收测试命令，未新增依赖。运行代码逐文件与两个已验收父提交一致。

本地：57项整合/新旧范围/OAuth模拟边界通过；依赖安全27负向反例和原生图像回环通过。真实浏览器跨模块验证复用隔离55449合成数据库、临时127.0.0.1:3220；3217旧实例读取超时，不重建数据，以当前实例API/下钻、已冻结源码与既有业务证据验证。浏览器、正式云端和生产结果以随后真实证据及唯一 Master 为准。所有生产/Tencent/真实手机结果不得由内部测试替代。

Related Versions / 实际读取的原始记录：
- 2026-11-09-customer-operations-github-delivery：最近第1份，明确190文件、最终身份测试修复和完整已验收交付。
- 2026-11-09-customer-operations-pagination：最近第2份，保留10条页长、指定页跳转和全量导出。
- 2026-11-09-customer-operations-ui-round3：最近第3份，保留最终UI与共享布局，不重设计。
- 2026-11-09-wecom-unified-entry-v1：保留一个入口四功能、历史OAuth兼容和精确旧候选保护；不重复安装。
- 2026-11-07-admin-phone-handoff：保留真实手机/浏览器隔离边界，既有正式镜像及部署脚本；旧一次性容量例外不继承。

回滚/停止：生产需确认准确Commit/版本/digest、容量和现有可恢复备份；不足即停止部署，不清理业务数据、卷、备份或其他服务。保留v1.4.31旧正式版本，不更改现有生产身份或客户数据。DataZone会话授权独立BLOCKED，真实手机入口由企业管理员亲自配置和确认。只清理本轮临时Next/Edge及编译缓存；保留原预览、合成库、源码和唯一证据。

UNIQUE_GOAL=两项成果整合上线；DEVIATION_VALUE=0；DEVIATION_STATUS=整合与必要验证范围内；GOAL_PROGRESS=整合完成验证中；PROGRESS_DELTA=保留双亲历史并建立单一整合范围；已完成=源码合并及57+27项保护检查；BLOCKER=最终CI与生产确认尚未完成；NEXT_SINGLE_ACTION=完成一次整合浏览器与云端容器验收。PRODUCTION_DEPLOY_PERMISSION=NONE。

真实Edge跨模块验收PASS_TEST：1440/390截图，七指标与下钻、团队、直接跳到第5页和筛选重置、第2页实际Excel包含全部30条正式记录、销售拒绝管理员查询/导出、四图标功能切换、默认reply OAuth路由。342客户/107记录完整行哈希前后一致，页面错误0；真实手机与生产仍未验证。临时3220实例和本轮编译缓存已停止清理，原3217与隔离库不动。

云端启动后的复核发现客户经营脚本严格限制127.0.0.1:55449/customer_operations_v1，而综合门禁默认库是5432/marketclaw_gate。仅补充现有临时PostgreSQL服务的回环端口及独立合成数据库，并在该步骤迁移/执行；不放宽脚本隔离断言，不复用生产或其他测试业务库。工作流及回归断言同步，运行代码冻结不变。

最终组合门禁在customer-context步骤暴露两条旧首页定义列表断言（企业成员人数、AI服务状态），均属于已验收UI已移除卡片。仅改为验证现有企业成员/AI运营标签，原链接和全部上下文/身份/租户/数据库断言保留。已检索同类首页断言；auth-mode此前已适配，其余适用脚本无同类失配。精确范围增加该验收脚本为240文件，不改产品运行代码。
