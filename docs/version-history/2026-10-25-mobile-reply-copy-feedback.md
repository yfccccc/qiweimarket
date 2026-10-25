# MOBILE_REPLY_COPY_FEEDBACK_20261025

- Date: 2026-10-25; status: CANDIDATE_NOT_DEPLOYED; production baseline: v1.4.25 / 90f05d763617a6e7f05beb1e4e9c393aea905716 (owner-confirmed).
- UNIQUE_GOAL: Restore reliable manual copying of edited AI replies in original WeCom phone browser and show “已复制” beside the copy button only after a reported successful clipboard operation; repeat tapping must copy again.
- Root condition in source: the old code solely awaited navigator.clipboard.writeText, which is missing/blocked in some WeCom WebViews; the only feedback was the workspace top notice, away from the scrolled reply button. Exact failing phone/browser trace not available, so compatibility improvement is not yet a phone-verified root-cause claim.
- CHANGE_SCOPE: new local UI-only copy helper tries document.execCommand('copy') synchronously inside the click gesture, falls back to navigator.clipboard.writeText, and reports false if both fail; preserves the active editor/selection. Smart reply panel shows adjacent success/failure status after actual API result, clears it after 2.4 seconds or on changed reply/session, and never disables repeated copies. Workspace continues to support weapon-script copy and top-level notice.
- DATABASE_CHANGE=NONE; APIs, authentication, DataZone, knowledge, AI model 260428, three-level response logic, send boundary, customer isolation, package dependencies, deployment scripts and other host services unchanged.
- Testing: isolated Node copy fallback/success/failure/repeat contract added to scripts/current-conversation-p0.test.js; actual TypeScript/build, GitHub CI/Release Gate, WeCom phone acceptance and production deployment remain PENDING at authoring time. Do not claim any of them completed from source editing alone.
- Deployment: preserve the accepted v1.4.25 image, configuration and validated recovery assets. This change requires a new immutable release identity and the normal full gates and capacity compliance; the prior one-time capacity exception does NOT carry forward. No server editing/building, cleanup or unrelated services changes.
- Rollback: retain the healthy v1.4.25 artifact and 260428 configuration, revert only this UI delta if new device copy regresses.
- Recent context read: 2026-10-24-yunmubao-smart-reply-incident.md (current model/phone acceptance and pin), 2026-10-24-yunmubao-agentid-maintenance.md (original WeCom employee entry), 2026-10-23-wecom-entry-recovery-v1424.md (phone workflow and no-alter-server boundary).
- Related Versions:
  - MOBILE_REPLY_LEVELS_RESTORED (2026-10-11-mobile-reply-levels-restored.md): keep simplified reply layout, three-level switch and manual-safe-copy promise.
  - REPLY_PAGE_FALLBACK_FIX (2026-10-12-reply-page-fallback-fix.md): preserve the actual page/editable reply behavior and explicit failures; avoid giving a fake success message.
  - YUNMUBAO_SMART_REPLY_INCIDENT_20261024: retain v1.4.25 production baseline, actual 260428 startup model, verified immutable release gates.
  - WECOM_ENTRY_RECOVERY_V1424: do not alter phone identity, OAuth, actual customer access or permissions.
- Status: CHANGES_STAGED_ONLY; release tag/image/production checks and phone behavior are not yet verified.
