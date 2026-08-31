# Script Call Graph

Every shell-to-shell edge below declares its interpreter. Sourcing `common.sh` is listed separately because it executes in the caller's declared shell.

| Caller | Callee | Contract |
| --- | --- | --- |
| operator | `execute-cutover.sh` | `bash execute-cutover.sh` |
| `execute-cutover.sh` | `nginx-atomic.sh switch-candidate` | explicit `sh` |
| operator | `execute-rollback.sh` | `bash execute-rollback.sh` |
| `execute-rollback.sh` | `rollback.sh` | explicit `sh` |
| `rollback.sh` | `nginx-atomic.sh rollback-verified` | explicit `sh` |
| `observe.sh` | `rollback.sh` | explicit `sh` |
| operator | `minute-zero-api-from-stdin.sh` | `bash minute-zero-api-from-stdin.sh` |
| `minute-zero-api-from-stdin.sh` | `curl-basic-wrapper.sh` | explicit `bash` at the repaired historical failure edge |
| `minute-zero-api-from-stdin.sh` | `api-gate-observable.sh` | explicit `bash` |
| `api-gate-observable.sh` | `curl-basic-wrapper.sh` | explicit `bash` |
| `curl-basic-wrapper.sh` | curl binary | direct binary `exec`, configured path only |
| `deploy.sh` | `health-check.sh` | explicit `sh` |
| `verify.sh` | `health-check.sh` | explicit `sh` |
| shared-host shell scripts | `common.sh` | POSIX dot/source in the caller shell |
| shell scripts | JavaScript helpers | explicit `node` |

The destructive package test removes execute permission from every nested `.sh` file, starts each formal outer entry with Bash, and exercises cutover dry-run, verified rollback dry-run including the nested atomic script, deploy/verify health-check probes, minute-zero edge checks, the full observable API gate and the Basic Auth curl helper. A separate negative probe attempts direct execution and requires a permission error that identifies the file and shell line.
