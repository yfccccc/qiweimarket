# OAuth gate historical object checkout repair

2026-12-02 (Asia/Shanghai), Codex. Status: local validation passed; cloud gate pending.

Objective: unblock the existing fixed OAuth diagnostic gate as part of the authorized five-hour MarketClaw recovery. Runtime candidate remains 5ed1512c2fe0cfa9b318f7a49d902ca52fe6f7f2, with parent 5e21061809d6fa3991da13aae4f3cab24c148a9f.

Baseline policy d8526ba25dd37e6b564c8d4504e5ad85d1ff90db was already committed and pushed. Run 46790246884 failed at policy verification because sparse checkout fetched blobless history; reading the previous workflow needed a lazy authenticated fetch after credentials were removed. No unchanged rerun was made.

CHANGE_SCOPE: remove the policy checkout's three-line sparse-checkout setting, retaining fetch-depth: 0, persist-credentials: false, exact workflow/candidate SHA binding and all existing gates. Candidate checkout, application, dependencies, permissions, configuration and APIs remain unchanged. This record and the index record the repair. DATABASE_CHANGE=NONE.

Validation: existing 11 scope/dispatch/PR compatibility/adapter checks pass. The local Windows sandbox and Administrator own different existing worktrees; validation used a process-only safe.directory entry for the exact fixed candidate directory, without global Git changes. git diff --check passes. The actual cloud checkout still requires verification in the corrected run. Existing successful build Run 46277815511 is reused, not rerun.

Risk and stop condition: this change only resolves policy history availability. It does not prove OAuth recovery, image availability or business acceptance. No production operation occurred. Revert this policy-only commit if the checkout correction regresses the workflow; no application rollback is needed.

Related Versions / actually read:
- 2026-12-01-oauth-independent-release-gate.md: latest policy scope, immutable three-file candidate and existing test evidence are preserved.
- 2026-11-26-v1440-command-get-corpid.md: runtime and policy identities remain separate; no baseline or callback behavior changes.
- 2026-11-24-yuanpei-current-reply-gate.md: retain exact source and dependency scope; do not merge unrelated candidates.
- 2026-11-24-yuanpei-rsa-registration-guard.md: retain real enterprise/RSA and phone acceptance boundaries; no credential or registration changes.
