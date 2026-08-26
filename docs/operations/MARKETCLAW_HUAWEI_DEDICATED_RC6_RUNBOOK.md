# MarketClaw 华为云独立实例运行手册

## 适用边界

本手册只适用于 `STANDARD_DEDICATED_DEPLOYMENT`：已经由用户确认、专供 MarketClaw 使用且没有其他用户业务数据的华为云 Ubuntu 独立实例。正式入口为 Caddy，运行服务仅为 `app`、`postgres`、`caddy`。不得自动购买实例、产生费用、修改 DNS、复用共享主机、在服务器构建源码或将 Secret 写入 Git。共享主机使用独立的受控运行手册，不削弱本模式。

在实例公网 IP 与安全 SSH 入口尚未明确提供前，发布流程必须停在 `READY_FOR_HUAWEI_CLOUD_PROVISIONING`。

## 实例确认与只读核验

部署人员先取得实例归属确认，再只读记录 Ubuntu 版本、CPU、内存、磁盘、可用空间、公网 IP、开放端口以及 Docker/Compose 可用性。若发现其他项目、未知数据或未知监听服务，立即停止，不做安装或变更。

主机只开放受控 SSH 以及 Caddy 所需的 80/443。PostgreSQL 不映射公网端口。所有运行时 Secret 只保存在实例权限受限的 `.env` 中；仓库只提供空值示例。

## 不可变发布输入

部署输入必须来自已通过 GitHub Release Gate 的同一个 RC6 tag：

- `MARKETCLAW_IMAGE`：GHCR 应用镜像的 `@sha256:<64 hex>` 引用；
- `MARKETCLAW_POSTGRES_IMAGE`：经批准的 PostgreSQL digest；
- `MARKETCLAW_CADDY_IMAGE`：经批准的 Caddy digest；
- `MARKETCLAW_EXPECTED_COMMIT`：tag 指向的完整 40 位 commit；
- `MARKETCLAW_EXPECTED_RELEASE_TAG=v1.0.0-rc6`；
- `MARKETCLAW_RELEASE_ID`：批准的发布标识；
- `MARKETCLAW_HEALTH_URL`：部署验收使用的受控 HTTPS 基址。

镜像 tag、commit、manifest、SBOM、provenance 与最终 digest 必须相互一致。禁止 `latest`，禁止服务器端源码修改或构建。

## Snapshot 与 SnapshotVerify

首次激活前先确认三个容器均健康，再执行 `scripts/backup.sh`。脚本会在 `backups/<snapshot-id>/` 生成数据库 custom dump、应用存储归档、Compose/Caddy 配置副本、非敏感 manifest 与 SHA-256 清单，并执行归档级 SnapshotVerify。

备份目录必须复制到实例外的受控存储。正式上线前，还应在隔离环境使用同一 snapshot 完成一次真实恢复演练；不得在生产实例用演练数据覆盖现有数据。

## 部署与验证

将已验证的 snapshot ID 设置为 `MARKETCLAW_SNAPSHOT_ID`，执行 `scripts/deploy.sh`。脚本只拉取三个不可变镜像并启动 Compose，不执行数据库 migration，也不构建源码。migration 必须在变更审查后作为独立批准步骤处理。

部署脚本随后调用 `scripts/health-check.sh`，核验三个容器运行、登录页可达，以及 `/api/build-info` 的 service、完整 commit 和 release tag 与批准输入一致。任何一项不一致都视为失败。

真实浏览器验收应覆盖 ADMIN/SALES 登录、刷新保持、权限拒绝、退出失效、租户隔离、空 Customer 状态、桌面/手机视口和无自动外发。验收通过后观察 900 秒；期间出现认证绕过、租户串线、持续 5xx、容器异常或意外写入，应立即回滚。

## 应用回滚与数据恢复

应用回滚不恢复数据库：把 `.env` 中的应用镜像、期望 commit、release tag 和 release ID 改回上一批准版本，保留已验证 snapshot ID，再执行 `scripts/deploy.sh` 和浏览器冒烟验收。

只有已审查的数据或 schema 变更确实要求恢复时，才可执行数据恢复。先在隔离环境验证 snapshot，然后设置 `MARKETCLAW_RESTORE_APPROVED=I_UNDERSTAND_THIS_REPLACES_DATA`，以 snapshot ID 调用 `scripts/restore.sh`。该操作会替换数据库与应用存储，完成后必须立即运行健康检查、认证、租户隔离和关键读路径验收。

## DNS 等待点

在独立实例部署、build-info、浏览器验收和 900 秒观察全部通过后，只输出 `READY_FOR_DNS_CUTOVER` 等待用户确认。本轮不自动修改 `market.zhengmu.cn` DNS。
