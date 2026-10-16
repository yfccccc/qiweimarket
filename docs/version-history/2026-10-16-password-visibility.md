# Password visibility — current local candidate delta

- Date/author: 2026-10-16 (Asia/Shanghai), Codex. Baseline: `9abc1943de41e2e3a8cec0b2242fe2b86846ffab`, existing `codex/sales-fact-clarity` branch.
- UNIQUE_GOAL: all existing MarketClaw password inputs share a show/hide control. Status: local interaction PASS; no separate release, build, push or production operation. DEVIATION_VALUE=0.
- Inventory: login (1 input), first-login/self-service password page (3), email reset (2), shared administrator temporary-credential fields (2). The last component already serves enterprise member create/reset and platform administrator create/reset. No existing visibility component was found.
- Minimal implementation: `components/password-input.tsx` and its CSS module; replace inputs in the four existing consumers. Each field starts hidden, has its own state and a right-hand 44px eye button, supports keyboard operation, and retains original name, autocomplete, constraints, values and change handlers. The button is `type="button"`; switching only changes the existing input's type.
- CHANGE_SCOPE: six UI files plus this record/index and local evidence. No page redesign or unrelated refactor. DATABASE_CHANGE=NONE. Authentication, password hashing/storage, API handlers, permissions, tenant boundaries and other candidate fixes are unchanged.

## Necessary verification

- Actual React page/component sources rendered in the in-app browser using synthetic accounts and intercepted in-memory API responses. This is local component/form interaction, not full authenticated application or production acceptance.
- Login; first password setting; normal password change; email password reset; enterprise member creation; platform administrator creation and reset dialog: visibility toggles and actual form-handler request values passed. Toggles did not submit forms. Existing confirmation mismatch still blocks the administrator request; sequentially typed short input still triggers native minlength validation. Tab, Space and Enter work, and platform reset autofocus remains on the password input.
- Layout: 320, 390, 768, 1024 and 1440 CSS pixels; no horizontal overflow on the account form, 44px targets remain within inputs. Platform reset dialog also checked at 390px. Subpixel containment tolerance is 0.5px, after observing a 0.000004px rounding difference.
- Scoped TypeScript noEmit PASS. Existing `account-password-management-acceptance.js` and `email-password-reset-acceptance.js` PASS with isolated in-memory stores. No model, mailbox, real account or database calls.
- Evidence: `docs/acceptance/2026-10-16-password-visibility.json`, source-component preview script and three screenshots. Browser redacts password values, so preservation was checked inside the actual form handlers against a synthetic value; no password values are written to the report.
- One attempted minlength check used programmatic fill, which does not set Chromium's user-edited minlength state. Retested with sequential typing and confirmed rejection; no product patch was made for that test setup behavior.
- Reused installed React/TypeScript dependencies. Temporary loopback-only preview served a 1.91 MB page from memory, then was stopped; browser tab closed and viewport reset. No dependency installation, database, Docker/WSL, full app build or generated bundle directory.
- Completion: local requested change is ready in the existing unreleased candidate; future combined release still needs its own acceptance/authorization. Revert only this commit to restore the prior inputs. Stop this round.

## Related Versions / original records consulted

- `2026-10-15-sales-fact-clarity.md`: recent local candidate and already accepted reply/UI work; keep unrelated changes intact and do not retest models.
- `2026-10-15-knowledge-office-import.md`: recent existing knowledge entry/import work; no knowledge changes in this task.
- `2026-10-15-v1419-release.md`: recent fixed release boundaries; this task does not authorize release work.
- `2026-10-10-account-password-management-v1.md`: directly related password forms, shared administrator temporary-credential component, forced change, confirmation and invalidation behavior. Reuse its component and unchanged server rules.
