# 驾驶舱第二轮 UI 验收

2026-11-09 · 当前分支 `codex/customer-operations-export-v1` · 本地合成测试通过，待负责人视觉验收。

预览：[驾驶舱](http://127.0.0.1:3217/admin) · [跟进记录](http://127.0.0.1:3217/admin/followup-records)。AUTH_MODE=test，仅使用原127.0.0.1隔离数据库；无需密码。

已实施：统一「驾驶舱」命名；压缩页头和七项指标；客户/记录以紧凑摘要行展示，完整内容可用鼠标或键盘展开；总数与翻页移至列表顶部；复用REPORT_PAGE_SIZE常量，默认10条；团队表页内直达、人员下钻回到列表。筛选、时间/统计口径、权限和导出范围不变。共用页长常量的报表消费者也使用10条，不新增页长接口。

## 截图

| 页面 | 桌面1440px | 手机390px |
| --- | --- | --- |
| 驾驶舱首屏 | [桌面](dashboard-1440.png) | [手机](dashboard-390.png) |
| 跟进记录首屏 | [桌面](records-1440.png) | [手机](records-390.png) |
| 客户展开 | [桌面](customer-expanded-1440.png) | [手机](customer-expanded-390.png) |
| 记录展开 | [桌面](record-expanded-1440.png) | [手机](record-expanded-390.png) |
| 团队表直达 | [桌面](team-1440.png) | [手机](team-390.png) |

## 实际结果

- 8组定向Edge检查全部通过：[原始结果](results.json)。320/390/768/1024/1440px均无页面横向溢出，总数/翻页在首条数据之前，首屏可见实际列表。
- 桌面与手机均验证七项指标下钻、组合筛选、空态、翻页、详情键盘展开、团队直达及人员下钻。
- 跟进查询25条：每页10条，第三页5条；从第二页点击Excel仍导出全部25条。两个终端导出逐单元格内容与本轮之前有效样例一致：[桌面导出](filtered-records-1440.xlsx)、[手机导出](filtered-records-390.xlsx)。
- 207个业务/API/数据库结构文件哈希未变，显示配置仅20→10；业务数据342客户/107记录完整行哈希前后一致；销售访问管理员查询403，导出非本人客户404；页面错误0。
- TypeScript无输出类型检查通过、既有索引范围scope-guard通过、改动diff检查通过。复用已有服务/依赖/业务验收，不做全量构建、重新seed或生产操作。
- 唯一验收脚本修正：原有包裹select的label文本含选项，精确标签定位失败；改为稳定表单name定位后续验，保留已通过组结果。失败首屏留作证据，不代表最终UI失败。

UNIQUE_GOAL=两个管理页第二轮UI；DEVIATION_VALUE=0；DEVIATION_STATUS=限定展示与已有页长配置；GOAL_PROGRESS=实现和本地技术验收完成；PROGRESS_DELTA=紧凑布局/展开详情/顶部分页/团队直达与桌面手机证据已交付；已完成=8组真实浏览器验收和边界核验；BLOCKER=BLOCKED_OWNER_ACCEPTANCE_MISSING（本轮视觉确认待取得）；NEXT_SINGLE_ACTION=负责人在3217验收两页。
