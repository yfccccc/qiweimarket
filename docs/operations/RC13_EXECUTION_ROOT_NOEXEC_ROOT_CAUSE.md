# RC13 execution-root noexec root cause and closed contract

V7 extracted the authorized v3 package below `/run/marketclaw-rc13-20260901T210133+0800` and directly executed `database-capacity-observable.sh`. The file was a verified `0755 root:root` regular file, but the containing `/run` tmpfs was mounted `noexec`. The kernel rejected the direct `execve` before Bash, the observable wrapper or the sealed SQL ran. This was not a file-mode, SQL or database failure.

The defect affected every executable object in v3, not only the first entry reached. The v3 Manifest contains 36 mode-0755 objects:

1. `fixtures/rc13-production-gate-fixture-runner.js`
2. `scripts/api-gate-observable.sh`
3. `scripts/backup.sh`
4. `scripts/build-final-package.sh`
5. `scripts/candidate-transport-orchestrator.sh`
6. `scripts/candidate-transport-preflight.sh`
7. `scripts/common.sh`
8. `scripts/curl-basic-wrapper.sh`
9. `scripts/database-capacity-observable.sh`
10. `scripts/deploy.sh`
11. `scripts/execute-cutover.sh`
12. `scripts/execute-rollback.sh`
13. `scripts/fixture-stage-command.sh`
14. `scripts/fixture-stage-observable.sh`
15. `scripts/health-check.sh`
16. `scripts/minute-zero-api-from-stdin.sh`
17. `scripts/nginx-atomic.sh`
18. `scripts/observe.sh`
19. `scripts/prepare-offline-image.sh`
20. `scripts/restore.sh`
21. `scripts/rollback.sh`
22. `scripts/security-boundary-acceptance.sh`
23. `scripts/snapshot.sh`
24. `scripts/verify.sh`
25. `tests/fixtures/fixture-stage-fault-driver.sh`
26. `tools/clean-room-package.js`
27. `tools/nginx-upstream-transform.js`
28. `tools/observation-decision.js`
29. `tools/offline-image-manifest.js`
30. `tools/pm2-expected-services.js`
31. `tools/release-manifest-canonicalizer.js`
32. `tools/render-production-gate-fixture.js`
33. `tools/runtime-dependency-lock.js`
34. `tools/sealed-change-authority.js`
35. `tools/verify-fixture-assets.js`
36. `tools/verify-release-manifest-authority.js`

Nineteen of these are production execution entries spanning topology capacity, snapshot, backup, restore, candidate deployment and verification, Fixture, authentication/API acceptance, transport, security boundary, cutover, observation and rollback. The rest are sealed child tools or isolated test/build entries; all share the same extraction/mount exposure.

The repaired contract separates immutable code from ephemeral state:

- `PACKAGE_EXEC_ROOT=/opt/marketclaw/execution-packages/<authorized-package-sha256>` is root-owned, cannot be written by group/other, has no symlink or traversal component, and must be on an exec-capable mount. It contains the archive, external Manifest and extracted package. Both the archive and the actual extracted tree are reverified for hashes, sizes, modes, owners and Authority before use.
- `WINDOW_STATE_ROOT=/run/marketclaw-rc13-<fresh-window-id>` is `root:root 0700` on the expected `noexec` mount. It contains only attestation, state, locks, PID files, redacted evidence and minimum-permission temporary data. Any executable regular file is rejected.
- `execute-package-entry.sh` is the only production dispatcher. It resolves a relative entry under the verified package root, rejects traversal/symlinks, rechecks the attestation and executes the target directly. State-bearing environment paths must resolve below the exact window state root.

The repair does not remount `/run`, use `bash`/`sh` to interpret a script stored there, change permissions to bypass the kernel, copy scripts to an unsealed onsite path, use `eval`, or edit production. Failure occurs before backup, candidate start, login or cutover.
