# 旧项目资产提取白名单

旧项目仅作为只读业务资产参考。以下条目只允许提炼业务规则或重新实现，不允许复制旧发布、认证、密封或部署体系。

| sourcePath | assetType | businessPurpose | reuseMethod | reasonForReuse | dependencyRisk |
| --- | --- | --- | --- | --- | --- |
| `app/api/visible-loop/*` | API 形态 | 客户上下文读取与作战记录保存 | 重新实现 | 已通过旧项目本地闭环验收 | 不复制旧鉴权或发布依赖 |
| `app/wecom-sidebar/visible-loop.tsx` | 页面交互 | 侧边栏客户作战台 | 提炼交互并重写 | 已验证桌面和手机可用 | 不复制旧 UI 依赖 |
| `lib/visible-product-loop.ts` | 业务规则 | 阶段判断、资料推荐、沙盘同步 | 提炼规则并重写 | 已验证 3/3 场景 | 不复制旧租户或密封逻辑 |
| `scripts/check-visible-product-loop.js` | 验收场景 | 三客户本地闭环验收 | 提炼测试用例 | 已验证刷新后持久化 | 不复制旧 P4 发布脚本 |
