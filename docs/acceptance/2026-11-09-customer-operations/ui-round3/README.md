# MarketClaw 第三轮 UI 本地验收

2026-11-09 · 当前分支 `codex/customer-operations-export-v1` · 仅本机合成测试环境。

**结果：第三轮 UI 已实施，9 组定向浏览器检查通过，等待负责人视觉验收。** 已在 Edge 打开管理员测试身份的[驾驶舱](http://127.0.0.1:3217/admin)及[跟进记录](http://127.0.0.1:3217/admin/followup-records)，无需密码。

## 实际改动

| 文件 | 本轮展示调整 |
| --- | --- |
| components/customer-reports/customer-dashboard.tsx | 七项指标分为 3 核心 / 4 风险；客户摘要按名称与状态、负责人和时间、下一步动作排列；保留逾期天数和全部详情 |
| components/customer-reports/followup-records.tsx | 顶部 Excel 主操作；桌面展开 / 手机折叠筛选；当前条件标签；时间、人员、结果摘要的层级 |
| components/customer-reports/reports.module.css | 限定管理报表的配色、字级、间距、分隔线、响应式布局和 40/44px 操作区 |
| components/admin/admin-shell.tsx | 保留原 7 个菜单，企业信息按需展开，紧凑企业与环境状态 |
| components/session-actions.tsx | 管理页原有账户链接和退出按钮收入原生菜单，支持 Escape；原权限查询及退出处理函数完全一致 |
| app/admin/admin.css | 共用后台视觉配色、页头及手机导航；修正短内容页导航被网格拉高的原有问题 |
| app/admin/layout.tsx | 向界面传入非生产测试环境显示标识，仅影响文字展示 |
| scripts/customer-reports-ui-round3.browser.js | 在现有只读浏览器验收方式上记录本轮定向检查，支持复用已通过组 |

还新增本目录证据、版本记录，更新版本索引及唯一 Master。完整清单：[changed-files.txt](changed-files.txt)；与本轮开始前本地成果比较的差异：[source-changes.diff](source-changes.diff)。未覆盖既有未提交成果，未提交或推送 Git。

## 前后截图

[全部同尺寸对照（可打开原图）](comparison.html)。左为第二轮，右为第三轮；1280px 的第二轮图是在本轮编辑前实际截取，其余使用原第二轮证据。

| 页面 / 视口 | 第三轮截图 | 第二轮 / 第三轮并排 |
| --- | --- | --- |
| 驾驶舱 1440×900 | [桌面](dashboard-1440.png) | [对照](compare-dashboard-1440.png) |
| 驾驶舱 1280×900 | [常见电脑](dashboard-1280.png) | [对照](compare-dashboard-1280.png) |
| 驾驶舱 390×844 | [手机](dashboard-390.png) | [对照](compare-dashboard-390.png) |
| 驾驶舱 320×740 | [窄屏](dashboard-320.png) | [对照](compare-dashboard-320.png) |
| 跟进记录 1440×900 | [桌面](records-1440.png) | [对照](compare-records-1440.png) |
| 跟进记录 1280×900 | [常见电脑](records-1280.png) | [对照](compare-records-1280.png) |
| 跟进记录 390×844 | [手机](records-390.png) | [对照](compare-records-390.png) |
| 跟进记录 320×740 | [窄屏](records-320.png) | [对照](compare-records-320.png) |

辅助证据：[导航展开](navigation-open-390.png)、[账户菜单](account-open-390.png)、[320px 筛选展开](record-filters-320.png)、[320px 当前条件及第二页](record-filtered-320.png)、[五个共用页手机检查](shared-contact-320.png)、[共用页桌面检查](shared-contact-1440.png)。每个共享页另有 1440/1280/390/320 原始截图。

## UI 与受影响功能回归

- 四个视口两页均无页面横向溢出；七指标标题完整、最多两行，手机核心 3 列 / 风险 2 列，指标按钮触控高度达标。手机顶部为 60px 导航 + 48px 企业信息。
- 1440/390px：全部七项指标点击结果与原 API 数值一致，客户每页 10 条，上一页/下一页、组合筛选、空态、详情键盘展开、团队直达和人员下钻均通过。
- 记录组合筛选得到 24 条；名称筛选得到 25 条。详情保留沟通原文、摘要、结果、实际动作、下一步、当时计划、待确认、资料、保存回复和记录编号。
- 从第 2 页真实下载 Excel，仍导出全部 25 条筛选结果。两份下载与第二轮文件逐行逐字段一致；最后一页 5 条，下一页禁用。[桌面下载](filtered-records-1440.xlsx) / [手机下载](filtered-records-390.xlsx)。
- 320px 补充验证：指标 Enter 下钻、筛选面板键盘展开、当前条件清晰显示、筛选后的第二页正常。手机主操作高度不低于 44px。
- 企业经营配置、成员、知识库、AI 服务、企微连接在 4 个宽度均检查；最终截图等待内容加载完成，无页面溢出或新增布局退化。当前栏目选中、全部 7 菜单、企业信息展开、账户菜单边界及 Escape 均通过。
- 管理员及销售一键测试登录落点、原退出请求与跳转正常。销售管理记录 API 返回 403，非本人客户导出返回 404。
- 342 个客户、107 条记录的完整行校验值在本轮前后、第二轮与本轮之间相同。Excel 仅追加原有正常导出审计，不写客户或跟进内容。
- 214 个受保护业务 / API / 数据库 / 认证 / 依赖文件哈希未变；两个完整详情展示块、报表控制器、账户权限读取与退出处理逐段一致。每页 10 条、统计及日期口径、导出范围保持原样。
- `npm run lint`（仓库现有 indexed scope-guard）通过；无增量 no-emit 类型检查通过；最终 Next webpack build（含 TypeScript）通过，构建进程使用 `NODE_ENV=production / AUTH_MODE=required`；`git diff --check` 通过。未运行无关业务全量、发布候选或生产门禁。

机器结果：[results.json](results.json)、[supplemental-results.json](supplemental-results.json)、[shared-layouts-loaded.json](shared-layouts-loaded.json)、[initial-visual.json](initial-visual.json)、[scope-check.json](scope-check.json)、[technical-results.json](technical-results.json)、[最终构建日志](build.log)。

## 边界及需要注意的事项

没有发现待修复的 P0/P1 视觉问题。团队宽表保留原容器内横向滚动，页面本身不横溢；长摘要继续按两行展示，展开后完整内容不截断。

当前合成企业知识库未启用，AI 服务未配置，企微未连接：检查的是这些现有状态及共用布局，没有为截图开启企业授权或业务服务。现有 test 身份没有正式密码会话，因此「我的账号」依旧由原账号 API 返回 401 并跳回登录；本轮验证菜单入口及原行为，不声称测试了正式密码修改。未设置、重置或提交任何密码。

唯一脚本定位问题是手机收起导航被可见角色定位排除，改为定位原导航容器后通过；原始 failure.png 保留。截图复核修正了短内容页导航拉高，并保留客户逾期天数；只重测相关展示和必要构建，复用已通过的业务结果。最终共享截图显式等待内容加载，避免加载态被当作完整页面证据。

## 本地资源与停止点

只监听 127.0.0.1:3217 和 127.0.0.1:55449，继续复用隔离测试库及已有依赖。构建后恢复原 tsconfig.json / next-env.d.ts 字节；已清理本轮独立构建目录（最终产物 217,360,247 字节）。保留既有预览、测试库及新已登录 Edge 窗口供负责人验收；截图、结果和唯一版本记录保留。无生产操作，无新增依赖、数据表、业务功能或正式登录机制。

UNIQUE_GOAL=驾驶舱及跟进记录第三轮纯 UI 精修；DEVIATION_VALUE=0；DEVIATION_STATUS=在批准 UI 范围内；GOAL_PROGRESS=本地实施与定向验收完成；PROGRESS_DELTA=3+4 指标分组、两行手机导航、列表层级、记录筛选与导出布局及同尺寸证据已交付；已完成=9 组浏览器检查、补充窄屏与共享布局检查、lint/类型/build、数据与源码边界核验、截图和 Master；BLOCKER=BLOCKED_OWNER_ACCEPTANCE_MISSING（仅本轮负责人视觉确认）；NEXT_SINGLE_ACTION=负责人在已登录 3217 页面进行视觉验收。PRODUCTION_DEPLOY_PERMISSION=NONE。
