# 客户经营 V1：负责人验收后的完整 GitHub 交付

2026-11-09。负责人已明确确认全部本地产品、第三轮 UI 和分页验收完成，并授权本次提交、推送和独立 Draft PR。此状态覆盖此前各轮报告中的待负责人验收标记；历史报告保留当时原始结果，不改写为已发生的远程结果。

## CHANGE_SCOPE

完整交付七指标驾驶舱、名单/筛选/团队、正式跟进查询及详情、单客户及企业全量 Excel、第三轮 UI、快速分页和管理员/销售测试入口。修正管理后台说明为「一个 MarketClaw 入口，内部四项功能」，不导入 PR102 的统一入口实现。

产品之外仅包含本产品测试/截图/报告/版本索引，以及必要 CI 分支路由、独立精确候选范围及其负向测试。验收脚本原有两处旧20条页长假设更新为当前10条（完整翻页按总数计算、25条末页为第3页）；CI证据输出到临时目录。没有产品功能扩展或无关重构。

独立候选 v1.0.0-customer-operations-v1-test，固定基线6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4。精确路径清单在 scripts/customer-operations-release-scope.json，无目录通配符。只对本仓库的指定PR分支及该分支手动工作流切换候选；旧profile文件和旧门禁代码不改。原CI的构建/类型/lint/租户/安全/业务检查保留；旧部署候选的镜像门禁由本分支客户经营临时数据库回归取代，其他分支原路径不变。不把Draft候选当作生产发布。

## DATABASE_CHANGE 与安全边界

DATABASE_CHANGE=NONE：无schema/迁移变更；客户经营复用已有模型，Excel复用既有导出审计。管理员限本企业，销售导出限本人客户，平台代管复用现有身份。统计北京时间口径、正式记录资格、5000条/16MB上限、公式注入防护均保留。正式认证、授权、DataZone、依赖与部署文件相对基线冻结。

本机生成的 next-env.d.ts、tsconfig.json 预览路径不提交，留在现有工作区供3217使用；不提交环境文件、数据库、缓存、依赖、fixture密码或会话。截图和xlsx均为明确标识的合成验收资料。源码/报告/日志现有secret-residue扫描为0。

## 已有有效验收

- [初始业务结果](../final-results.json)：隔离数据库7组、真实浏览器6组及已记录业务/权限/安全检查。
- [第三轮 UI](../ui-round3/README.md)：9组浏览器、4宽度截图与共用布局、最终构建。
- [快速分页](../pagination/README.md)：两页1440/390共4组、无效页码无请求、筛选保留、Excel25条内容一致。
- [测试登录边界](../test-login-boundary.json)：正式认证不变，生产test模式拒绝。
- 本轮本地身份/跟进事实/越权单元回归10/10通过。新候选负向测试、提交范围及云端实际结果在PR和唯一Master记录。

负责人已验收；允许GitHub提交，不代表合并或部署授权。PR102保持原HEAD及Draft状态。所有远程结果必须以实际run为准，不在提交前宣称CI通过。

UNIQUE_GOAL=客户经营V1一次性GitHub交付；DEVIATION_VALUE=0；DEVIATION_STATUS=产品完整范围及必要CI适配；GOAL_PROGRESS=本地验收已确认，提交前审计完成；PROGRESS_DELTA=完整文件范围、文案和独立候选就绪；已完成=源码/证据/边界核对；BLOCKER=等待实际远程CI结果；NEXT_SINGLE_ACTION=精确暂存提交、推送并验证独立Draft PR。PRODUCTION_DEPLOY_PERMISSION=NONE。
