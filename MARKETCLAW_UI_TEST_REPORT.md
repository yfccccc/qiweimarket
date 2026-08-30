# MarketClaw UI Phase 1 Test Report

## Baseline and scope

- Baseline tag: `v1.0.0-rc11`
- Baseline commit: `ac705212692307c24d9e378f59e4b91c176c5e67`
- Branch: `feature/marketclaw-human-ui-phase1-v1`
- Production accessed: no
- Application/API/database/permission/tenant/AI/WeCom logic changed: no

## Required checks

| Check | Result | Evidence |
| --- | --- | --- |
| Dependency install | PASS | `npm ci`, 0 vulnerabilities |
| Lint / scope guard | PASS | `npm run lint` |
| Typecheck | PASS | `npx tsc --noEmit` |
| Production build | PASS | `npm run build`; all application and API routes compiled |
| UI scope contract | PASS | `npm run test:ui-phase1`; protected application paths unchanged |
| Browser acceptance | PASS | `npm run test:ui-phase1-browser`; 19 assertions, no unexpected browser error |
| Responsive layouts | PASS | 1440×1000, 1024×768 and 390×844; no horizontal overflow |
| ADMIN / SALES | PASS | ADMIN management loaded; SALES management request rejected with expected 403 |
| Customer switch | PASS | URL, selector and rendered customer context updated together |
| Three reply modes | PASS | 简短 / 标准 / 详细 each produced a non-empty reply |
| Copy reply | PASS | clipboard received the generated synthetic reply |
| WeCom draft entry | PASS | request issued; `automaticSendEnabled=false`, `remoteCallMade=false` |
| Save battle record entry | PASS | scoped synthetic request issued through the existing handler; no persistent test write |
| Zero-customer state | PASS | real empty isolated database, both supported entry actions visible |
| Loading / error / disabled | PASS | explicit lifecycle screenshots and single error location |
| Keyboard accessibility | PASS | first tab target is an input with a 3px visible outline |
| Mobile touch / reflow | PASS | 390px navigation, controls and work area reflow without desktop shrink |
| Secret scan | PASS | changed-file high-confidence secret match count = 0 |

## Existing regression results

Passed suites:

- `test:scope-guard`, `test:build-info`, `test:cnas`, `test:cnas-real-sales`, `test:dify-phase6`
- `test:local-loop`, `test:http-loop`, `test:fixture-isolation`, `test:product-parity`
- `test:wecom-sidebar`, `test:wecom-callback-protocol`, `test:v1-auth-boundary`, `test:auth-mode`, `test:customer-context`
- `test:pilot-p0-factual-grounding`, `test:p0-internal-metadata`, `test:rc-output-quality`
- `test:rc-multi-tenant-isolation`, `test:database-tenant-attack`, `test:rc11-api-state-tenant`
- `test:pilot-multi-user`, `test:visible-output-metadata`

Three legacy assertions fail unchanged on the clean RC11 baseline and therefore are not regressions introduced by this branch:

1. `test:business-pack-grounding` expects an obsolete exact source string and does not recognize the RC11 safe-context conditional.
2. `test:browser-smoke` expects an absent `customerId` to auto-select a customer, while RC11 intentionally requires explicit customer selection on focused routes.
3. `test:workbench-context` carries the same obsolete auto-selection expectation.

The replacement Phase 1 browser acceptance uses the locked RC11 explicit-selection contract and covers the affected routes and controls. The authentication suite completed every assertion successfully; its Windows child-process cleanup did not terminate the parent promptly, and the task verified that no listener remained on its isolated port.

## Browser states captured

- Login: desktop, tablet and mobile.
- Zero customer: desktop inside the full workbench shell.
- Advisor: ungenerated, loading, success, failure, disabled actions, desktop/tablet/mobile.
- Customer sandbox, arsenal, action log, ADMIN and SALES.
- The full SHA-256 list is in `docs/ui-phase1/SCREENSHOT_MANIFEST.md`.

## Skills used

- `frontend-ui-engineering`: enforced semantic landmarks, WCAG 2.1 AA focus visibility, responsive reflow and explicit loading/error/disabled states.
- `UIyouhua`: drove the task-first hierarchy, quiet visual system, compact B2B density, minimal motion and the required Before / After / Why audit.
- `browser:control-in-app-browser`: established the visual validation workflow and viewport/state evidence requirements. The in-app browser could not reach the restarted loopback server, so final automated evidence used the repository's Playwright runtime with the same explicit-ready-selector method.

## Conclusion

The UI branch changes presentation and UI copy only. Core business tests did not decline relative to RC11, and no production system was accessed.
