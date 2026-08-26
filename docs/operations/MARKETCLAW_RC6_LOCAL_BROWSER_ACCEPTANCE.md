# MarketClaw RC6 local browser acceptance

Date: 2026-08-26 (Asia/Shanghai)

Status: PASS

## Candidate and boundary

- Code candidate: `963983b820b49920449a63f05f3ce83d17b0b811`
- Release tag injected for local build: `v1.0.0-rc6`
- Runtime: Node.js `22.18.0`, PostgreSQL bound to `127.0.0.1`, `AUTH_MODE=required`
- Browser surface: Codex in-app browser plus the repository Playwright acceptance suite
- Credentials: randomly generated TEST_ONLY ADMIN/SALES credentials; values were not printed, logged, captured, or committed
- External effects: no customer message was sent, no DNS or production host was accessed, and no BattleRecord was created

## Browser results

| Check | Result |
| --- | --- |
| Incorrect password rejected | PASS |
| SALES correct-password login | PASS |
| SALES refresh retains session | PASS |
| SALES `/admin` access denied | PASS |
| ADMIN correct-password login | PASS |
| ADMIN page access and refresh | PASS |
| Visible logout control | PASS |
| Logout clears session and protected route redirects to login | PASS |
| Empty tenant renders explicit zero-Customer state | PASS |
| Empty tenant shows no other-tenant customer identity | PASS |
| 390px mobile viewport has no horizontal overflow | PASS |
| 1366px desktop viewport has no horizontal overflow | PASS |
| Public `/api/build-info` returns exact commit and release tag | PASS |

The deep browser suite additionally passed canonical context fallback, cross-BusinessPack rejection, customer-switch persistence, dirty/loading/success/error Advisor lifecycle, retry, message-revision isolation, delayed stale-response rejection, reply-mode isolation, and mobile/desktop focused-workbench checks. Browser console error count was zero.

## Database and artifact audit

- `BattleRecord` count after acceptance: `0`
- Empty-tenant `Customer` count: `0`
- Empty-tenant TEST_ONLY user count: `2`
- Tenant 001 business status remains `WAITING_FOR_BUSINESS_CONFIRMATION`; no enterprise, Customer, formal member, or business data was bound to Tenant 001
- Browser screenshots are local acceptance evidence and remain outside Git/release build context

## Workspace preservation

- Original workspace commit: `8f5c8c67e91c2cdf787d0aa92206a2645caaf986` (RC5)
- Original workspace untracked file count: `276`
- Original workspace files were not deleted, moved, overwritten, staged, or cleaned
- Formal RC6 changes were made only in the clean worktree on `codex/rc6-release-chain-repair`

## Deployment decision

- Production target: Huawei Cloud dedicated server
- Deployment standard: Caddy
- Legacy shared-host compatibility: cancelled; no legacy shared-host deployment files remain in the RC6 candidate
- Huawei deployment is not authorized until an instance/IP/SSH target is provided and GitHub Release Gate, immutable RC6 image, SBOM, and provenance are complete
