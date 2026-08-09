# Test Data Inventory

本清单描述自动验收实际触及的数据边界。自动回归不得把真人销售客户当作写入夹具。

| 命令 | 数据库读取 | 数据库写入 | 文件写入 | 清理与持久性 |
| --- | --- | --- | --- | --- |
| `test:cnas` | BusinessPack、8份资料、9条话术、`lead-001`绑定 | 无 | 无 | 只读 |
| `test:cnas-real-sales` | 无真实数据库；使用内存 mock | 无 | 无 | 只读 |
| `test:dify-phase6` | 无真实业务数据 | 无 | 无 | 只读；无真实HTTP |
| `test:local-loop` | 源码与结构检查 | 无 | 无 | 只读 |
| `test:product-parity` | 源码与结构检查 | 无 | 无 | 只读 |
| `test:wecom-sidebar` | 源码与适配器检查 | 无 | 无 | 只读；自动发送关闭 |
| `test:auth-mode` | 认证模式逻辑 | 无 | 无 | 只读 |
| `test:http-loop` | CNAS pack、资料、专用客户 | 仅写 `test-cnas-sales-http-loop` 及其 BattleRecord | `acceptance-artifacts/`（已忽略） | 前置清理、确定性创建、验证持久化、最终删除；同时快照确认 `lead-001` 未变化 |
| `test:fixture-isolation` | 检查专用fixture是否残留 | 无 | 无 | 只读 |
| `preflight` | 数据库身份、BusinessPack和资料计数 | 无 | 无 | 只读 |

## Fixture 规则

- `lead-001` 仅可用于稳定只读验收。
- 所有自动写入客户必须使用 `test-*` 明显标识。
- 专用 fixture 只能写入本地已批准数据库，并必须在 `finally` 中确定性清理。
- 不得删除、改写或“恢复”为猜测值的真人 Action Log。
- 回归后 `test:fixture-isolation` 必须证明 fixture Customer 与 BattleRecord 均为零。

`prisma db seed`、`db:load-cnas` 和 migration 是显式维护命令，不属于自动回归，`verify:marketclaw` 禁止调用。
