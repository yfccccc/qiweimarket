# Clean Linux Extraction Test

## Environment

- Source commit: `0db3e387d0c4db78ff315962c3e2165a2b19c8bc`
- Archive SHA-256: `69f52af5c2a97f986366d560f35fccb452a179ca6712cc857c1dd2edf9fc8d72`
- Clean hierarchy: `/opt/marketclaw-rc13-final-package-contract/pr-0db3e38/extracted/marketclaw-final-package`
- User/owner: `root` / `root:root`
- umask: `0077`
- formal entry shell: Bash
- production upstream changed: `false`

## Results

- CRLF hits: 0.
- Manifest verification: 36/36 file hashes, sizes, newline formats, modes and owners matched.
- All extracted nested shell execute bits were deliberately removed in the destructive test copy.
- The outer cutover, rollback and minute-zero entries were started only through Bash.
- Cutover dry-run reached `nginx-atomic.sh switch-candidate`.
- Rollback dry-run reached `rollback.sh` and then `nginx-atomic.sh rollback-verified`.
- Deploy and verify probes reached `health-check.sh` through explicit `sh`.
- Minute-zero passed the repaired wrapper edge, then exercised all 15 observable API-gate records through the Bash curl wrapper.
- Direct execution of the non-executable outer test copy failed with the exact file name, permission error and shell line 1.

Result: `exact_final_package_test=PASS`, `no_execute_bit_dependency=PASS`, `complete_call_graph_exercised=PASS` for the PR package. Post-merge exact-package generation, transfer reconciliation and RC13-only candidate execution remain separate gates.

## Failed precursor attempts retained

- First precursor: rejected because 34 CRLF files reached Linux and Bash failed at `pipefail`.
- Second precursor: LF and call graph passed, but the provisional manifest mode policy did not describe four existing executable Node tools.
- Third precursor: call graph passed, but the external check still treated those four declared Node tools as ordinary 0644 files.
- Fourth precursor above: declared the exact executable Node tool set, and manifest plus execution tests passed without server-side chmod or content modification.
