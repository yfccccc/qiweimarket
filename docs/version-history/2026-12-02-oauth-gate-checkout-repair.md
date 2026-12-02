# OAuth gate historical object checkout repair

2026-12-02 (Asia/Shanghai), Codex. Status: minimal packaging derivative image and independent release gate passed; production access and real business acceptance remain blocked.

Objective: unblock the existing fixed OAuth diagnostic gate as part of the authorized five-hour MarketClaw recovery. Runtime candidate remains 5ed1512c2fe0cfa9b318f7a49d902ca52fe6f7f2, with parent 5e21061809d6fa3991da13aae4f3cab24c148a9f.

Baseline policy d8526ba25dd37e6b564c8d4504e5ad85d1ff90db was already committed and pushed. Run 46790246884 failed at policy verification because sparse checkout fetched blobless history; reading the previous workflow needed a lazy authenticated fetch after credentials were removed. No unchanged rerun was made.

CHANGE_SCOPE: remove the policy checkout's three-line sparse-checkout setting, retaining fetch-depth: 0, persist-credentials: false, exact workflow/candidate SHA binding and all existing gates. Candidate checkout, application, dependencies, permissions, configuration and APIs remain unchanged. This record and the index record the repair. DATABASE_CHANGE=NONE.

Validation: existing 11 scope/dispatch/PR compatibility/adapter checks pass. The local Windows sandbox and Administrator own different existing worktrees; validation used a process-only safe.directory entry for the exact fixed candidate directory, without global Git changes. git diff --check passes. The actual cloud checkout still requires verification in the corrected run. Existing successful build Run 46277815511 is reused, not rerun.

Risk and stop condition: this change only resolves policy history availability. It does not prove OAuth recovery, image availability or business acceptance. No production operation occurred. Revert this policy-only commit if the checkout correction regresses the workflow; no application rollback is needed.

## Confirmed packaging blocker and minimal correction

Gate Run 46791812519 at policy 704a5ee passed the original failed checkout/scope step and all pre-container checks, then failed at Docker build. Image Run 46541215089 attempt 2 failed for the same reason: Alpine v3.23 x86_64 now resolves libcrypto3/libssl3 3.5.10-r0 and cannot satisfy the Dockerfile's 3.5.9-r1 pins (exit 4). The official index https://dl-cdn.alpinelinux.org/alpine/v3.23/main/x86_64/ independently lists both new packages. Neither failed build was retried unchanged. No diagnostic digest was produced.

Application packaging commit d0b58ec66a2d091de3b056bdc177f387fef621b6 has exactly one parent, original diagnostic 5ed1512c2fe0cfa9b318f7a49d902ca52fe6f7f2. Its sole changed file is Dockerfile: four occurrences each of libcrypto3/libssl3 are pinned to 3.5.10-r0. Base image digest, npm, Node, application dependencies and all diagnostic/business source blobs are unchanged. Original candidate and tag are retained. The derivative must use its own commit/build identity and a new unique artifact tag; it must never be represented as 5ed1512.

Policy CHANGE_SCOPE additionally registers this exact derivative SHA and Dockerfile blob, allows only the original and registered derivative in the same workflow, and verifies exact parent chain, Dockerfile-only incremental diff, original three diagnostic blobs and four total changed files from production. Existing RC8, security, capacity and rollback checks remain intact. No broad version or file allowlist is introduced. Local 13 tests pass, including malformed lineage, changed diagnostic blob, wrong Dockerfile and unauthorized dispatch rejection. DATABASE_CHANGE=NONE; this is an image dependency correction only, not an OAuth root-cause fix.

Current production read-only evidence: public /api/health returned HTTP 200 with status ok at 2026-12-02T02:03:57Z. Huawei console shows the expected instance running. SSH audit authentication failed; remote-login action was rejected by automatic approval review pending explicit high-privilege read-only scope. No production shell, configuration, database, account or key was changed. Exact running identity, current capacity and recovery assets remain unverified.

## Immutable image and auth-test cleanup

Image Run 46793628726 attempt 1 succeeded, including independent immutable pull and startup. Tag v1.4.40-oauth-diag.d0b58ec and commit d0b58ec are bound to image digest sha256:9ecbfbbaa78a7d0ad0d70127c0a2db4e08754fc05d7d81e70ed36bd7ab44a442. Offline archive SHA256 is ddfd0445aa1df86186f0debc44eaf3c5929eb843e3bcf731483064a8b42d443a. This artifact is retained and must not be rebuilt. PR120 is a one-file stacked Draft against PR119; no merge/deployment.

Gate Run 46793504942 passed container build and shared Compose integration, but its final clean-source assertion rejected modified tsconfig.json. The same run's auth-mode log explicitly reports Next adding only `.next-auth-mode-acceptance/dev/types/**/*.ts`. The policy now restores original bytes immediately after that test only if the worktree has no other changed/untracked file, candidate lineage is exact, and parsed configuration equals the original with exactly that one appended include. Compiler-option changes, extra/missing/duplicate includes or any other config change are rejected before writing. The final clean-source check remains unchanged. Local 14 tests pass, including unrelated-change rejection. No application or image identity changes for this cleanup correction; the previously built artifact is reused.

Run 46794869392 rejected cleanup immediately after auth-mode because that is earlier than the previously observed final-state evidence. The two-failure rule stopped further cloud reruns for investigation. Source review showed auth-mode changes Next distDir; a local call of the exact existing Next 16.4.6 declaration generator reproduced next-env.d.ts changing for the test distDir and returning byte-for-byte to the tracked file under the production distDir. No server, database or full local build was started. The first local dependency directory was 16.3.3 and was rejected before generation; the existing exact 16.4.6 dependency directory was reused.

The cleanup is therefore moved after production build/BUILD_ID verification and before Docker build, when Next has already restored next-env.d.ts itself. Its allowed content and file scope are NOT expanded; final identity/source gates remain intact. The sequencing assertion now requires this placement. This supersedes the earlier immediately-after-test placement. Same application commit, PR120 and successful immutable image remain unchanged.

## Verified readiness and current stop boundary

Independent gate Run 46796319717 succeeded at 2026-12-02T02:42:00Z on policy 57b496728d49a0a204f1655a64ad052f12fed96c with exact candidate d0b58ec66a2d091de3b056bdc177f387fef621b6. It passed the exact source restoration, build identity, Docker and shared Compose checks. Existing image Run 46793628726 is reused; no rebuild or production deployment occurred. Draft PR120 records both successful runs and immutable image identity.

At 2026-12-02T04:09:21Z the public health endpoint returned HTTP 200, status ok. This proves public endpoint reachability only. Production version, capacity, backups and rollback assets have not been freshly verified. SSH audit authentication was denied; automatic approval review rejected cloud remote login pending explicit scoped read-only authorization. That question remains unanswered. No credentials, production data, configuration or unrelated service were modified.

The existing desktop WeCom launch tool did not return a usable UI, eventually reporting an expired continuation after an abnormally long wait. A bounded follow-up inventory also timed out. UI work stopped; desktop and mobile acceptance remain unverified. No fresh OAuth/provider error code was obtained, and no business root cause or recovery is claimed. The user deadline remains 2026-12-02 14:51 Asia/Shanghai; tool delay does not extend it.

UNIQUE_GOAL=彻底恢复MarketClaw企业微信真实业务闭环
DEVIATION_VALUE=必要的Dockerfile八处固定包版本修正及门禁测试产物恢复；另有界面工具异常长时间挂起。未扩大业务功能或生产范围。
DEVIATION_STATUS=已停止无效界面重试；代码与制品准备完成，后续生产取证受访问边界阻塞。
GOAL_PROGRESS=诊断制品与正式门禁通过；真实业务恢复未验证。
PROGRESS_DELTA=从不可构建、门禁失败推进至固定候选和制品验证通过；尚无真实登录恢复进展。
已完成=最小打包修复、独立门禁、不可变镜像独立启动验证、公开健康复核。
BLOCKER=生产只读访问授权/身份未解决；BLOCKED_OWNER_ACCEPTANCE_MISSING。
NEXT_SINGLE_ACTION=取得对目标生产实例明确的只读访问确认后，核验现状并获取脱敏OAuth失败证据。

Related Versions / actually read:
- 2026-12-01-oauth-independent-release-gate.md: latest policy scope, immutable three-file candidate and existing test evidence are preserved.
- 2026-11-26-v1440-command-get-corpid.md: runtime and policy identities remain separate; no baseline or callback behavior changes.
- 2026-11-24-yuanpei-current-reply-gate.md: retain exact source and dependency scope; do not merge unrelated candidates.
- 2026-11-24-yuanpei-rsa-registration-guard.md: retain real enterprise/RSA and phone acceptance boundaries; no credential or registration changes.
