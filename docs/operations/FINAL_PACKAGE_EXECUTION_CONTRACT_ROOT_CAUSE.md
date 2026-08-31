# Final Package Execution Contract Root Cause

## Exact failure

The prior production window reached the first unauthenticated edge assertion and correctly received HTTP 401. The next authenticated assertion stopped before curl or RC13 because the window-local `minute-zero-api-from-stdin.sh` directly executed `curl-basic-wrapper.sh`. SCP had delivered the readable wrapper without its execute bit, so Bash returned exit 126 (`Permission denied`) at the historical line 65. This was a packaging and invocation contract defect, not an application or security assertion result.

## Contract repair

- `minute-zero-api-from-stdin.sh` calls the Bash-only curl helper as `bash "$wrapper"`.
- `api-gate-observable.sh` accepts a readable wrapper path and also calls it through `bash`; the helper's execute bit is irrelevant.
- Cutover and rollback outer entries call POSIX-compatible nested scripts through `sh`.
- `deploy.sh` and `verify.sh` call `health-check.sh` through `sh`.
- `rollback.sh` and `observe.sh` call their nested rollback chain through `sh`.
- An unreadable helper fails with exit 126 and identifies the caller, target and line before any request or production mutation.

The final archive is built from a reviewed Git commit, normalizes any Windows/CRLF source to LF before packaging, fixes regular-file mode at 0644 and directory mode at 0755, and records root:root as the archive owner. It is accompanied by a per-file manifest containing SHA-256, byte size, newline format, mode, expected owner, interpreter and callers. No server-side chmod or content repair is part of the contract.

## Safety boundary

This repair is operations-only. It does not change application code, schema, migrations, image, Tag, Release, production upstream or WeCom behavior. Candidate execution remains separately authorized and must use the exact transferred and extracted archive.
