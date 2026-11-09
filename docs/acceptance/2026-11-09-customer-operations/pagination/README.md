# MarketClaw 客户经营 V1：分页体验优化

2026-11-09 · codex/customer-operations-export-v1 · 当前第三轮 UI 本地分支。

已完成：两页共用 ReportPagination，桌面集中显示总数、当前页/总页数、首页、末页、相邻页码和直接跳转；手机显示总条数及紧凑的「上一页 / 当前页·总页数 / 输入 / 跳转 / 下一页」。支持 Enter，当前页高亮，边界按钮禁用，空值、非整数、越界输入提示且不发请求；重复跳转当前页不发请求。加载成功后同步页码，分页离开视口时滚回列表区域。

仅两处产品源码修改：
- `components/customer-reports/report-controls.tsx`：现有 ReportPagination 的输入及展示，两个管理员页面启用；销售保留原分页。
- `components/customer-reports/reports.module.css`：仅分页布局、选中/错误状态、响应式与触控区域。

查询控制器、请求、导出函数逐段不变；筛选变化回到第1页、翻页保留筛选复用原逻辑。215个受保护源码文件哈希不变，未改 API、权限、数据库、账号、统计、默认每页10条或导出范围。源码差异：[source-changes.diff](source-changes.diff)；范围核验：[scope-check.json](scope-check.json)。

## 截图

| 页面 | 1440px | 390px |
| --- | --- | --- |
| 驾驶舱，第5页 | [桌面](dashboard-1440.png) | [手机](dashboard-390.png) |
| 跟进记录，第2页 | [桌面](records-1440.png) | [手机](records-390.png) |
| 无效页码提示 | [驾驶舱](dashboard-invalid-1440.png) | [记录页](records-invalid-390.png) |

## 定向验收

两页 × 两个视口，4组 PASS：输入按钮跳转、Enter、首末页/相邻页码、七类无效输入无请求、同页无请求、页码及实际列表一致、筛选重置及条件保留、每页10条、边界禁用、无横溢和40/44px按钮。另检查空结果输入及按钮禁用、销售原分页和管理员记录403限制。页面错误0。

两种视口均从第2页实际下载25条筛选记录，逐行逐字段与第三轮一致：[桌面 Excel](filtered-1440.xlsx)、[手机 Excel](filtered-390.xlsx)。机器结果：[results.json](results.json)。可复现脚本：[browser-check.cjs](browser-check.cjs)，在项目根目录运行 `node docs/acceptance/2026-11-09-customer-operations/pagination/browser-check.cjs`，仅使用已有本机合成环境，无 seed 或客户数据写入；导出沿用原审计。

类型检查、既有 lint、diff check 通过。未重复 build、完整业务测试或发布门禁。唯一测试脚本问题：记录页已经跳到末页后又点击禁用末页按钮；修正测试前置步骤后通过，复用驾驶舱结果，failure.png保留。无待修复分页问题。

[已登录驾驶舱](http://127.0.0.1:3217/admin) · [跟进记录](http://127.0.0.1:3217/admin/followup-records)。保持原127.0.0.1:3217、AUTH_MODE=test及隔离合成库；无新增依赖/服务/构建目录，无提交、推送或部署。唯一 Master 与版本索引已更新。

UNIQUE_GOAL=两页快速分页；DEVIATION_VALUE=0；DEVIATION_STATUS=限定分页组件及样式；GOAL_PROGRESS=本地完成待负责人验收；PROGRESS_DELTA=页码/首末页/Enter跳转和紧凑排列交付；已完成=4组专项、截图、导出一致性、类型/lint及边界核验；BLOCKER=BLOCKED_OWNER_ACCEPTANCE_MISSING；NEXT_SINGLE_ACTION=负责人在已登录驾驶舱验收分页。
