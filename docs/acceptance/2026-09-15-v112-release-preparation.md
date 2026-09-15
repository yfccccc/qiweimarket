# v1.1.2 正式发布准备

- 授权目标：范围核对、PR/完整 CI、门禁通过后合并 main、唯一 v1.1.2 镜像与固定制品独立验收。禁止生产部署和资产清理。
- 分支：codex/admin-console-v1.1.2；本轮实时 fetch 正式 main：1525c6bdef47e73af5b64138e551ade33a8ebc42。
- UI_VISUAL_ACCEPTANCE=PASS：负责人在 UI 收口后明确回复“视觉通过”，本轮再次确认该事实；不再标记缺少视觉验收。
- 待完成：当前候选 PR CI、固定镜像身份与真实/等价验收。视觉通过不代替固定制品验收。

## Release Scope

应用差异只包含四管理页、共用布局/身份条、知识列表、局部样式、会话导航类名、现有后台 GET 的会话限定只读身份与统计、知识接口两条中文错误文案。数据库、迁移、认证、租户逻辑、知识服务/检索、销售核心代码、依赖与镜像定义均未修改。

发布准备同步维护与本 UI 直接相关的已有检查：旧“企业设置/资料管理”单页检查改为概览、成员页、销售资料页及共用 shell；保留原权限、认证、隔离断言，知识浏览器入口移至 /admin/knowledge。范围门禁采用逐项文件白名单，并新增相对 v1.1.1 main 的完整精确差异检查；不新增目录通配符，不修改任何运行时安全门禁。生成的本地静态预览仅在其精确目录忽略，不提交为正式源码。

## 执行记录

- 正式仓库：yinuocheng123-cloud/qiweimarket；default_branch=main，当前认证具备 push 权限。
- 本地商业闭环合约：PASS。
- Git/Docker 初次访问受沙箱凭据/管道权限限制，受控提升后只读访问成功；没有修改 TLS、安全配置或清理资源。
- 本地 v1.1.1 镜像保留：ghcr.io/yinuocheng123-cloud/marketclaw:v1.1.1，仓库摘要 sha256:e4b1f6a9ba9b6abb1ff401aa7e4e2be19980f29c73a30345cf8d3b0f42214a6c。回滚链完整验收待后续只读验证。
- PR_STATUS=PENDING；CI_STATUS=PENDING；MERGE_STATUS=NOT_RUN；FIXED_ARTIFACT_ACCEPTANCE=NOT_RUN。
- PRODUCTION_CHANGED=false。

后续外部运行结果记录在本项目验收目录，合并后不为追加执行记录重建已固定镜像。

### 发布前本地验证

后台会话作用域合约、知识内存合约、真实 PostgreSQL 知识上传/检索/去重、Fast Sales 六场景、客户上下文、真实多用户角色/登录、双租户业务隔离和原认证 HTTP 流程均 PASS。数据库攻击测试因复用 QA 库名不满足其限定规则而拒绝，保持规则不变，由现有 CI 的合规隔离测试库执行。认证测试自动生成的 next-env/tsconfig 类型路径已恢复，不纳入发布。
