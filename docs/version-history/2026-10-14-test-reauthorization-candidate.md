# MarketClaw test reauthorization candidate

- Date/author: 2026-10-14 / Codex. Status: ISOLATED_VALIDATION_PASS_NOT_PUBLISHED.
- Baseline: v1.4.17 / d32201696066a2ffba7e26a86079f0f76ce8344c. Branch: codex/test-reauth-v1417.
- Unique objective: make the existing browser authorization entry explicitly configure test authorization and restrict its callback to updating the existing installation.
- Production publication permission: NONE. No Tencent authorization, deployment, configuration write, customer-data read or failed CUA call was performed.

## Change scope

- provider-client.ts: set_session_info with session_info.auth_type=1 after preauthorization; only explicit numeric errcode=0 permits continuation.
- Existing /api/wecom/install?auth_type=1 routes the administrator browser to the existing /api/admin/wecom/connect?auth_type=1. The latter retains its platform-impersonation identity requirement; no new role or permission is granted. Requests without auth_type retain formal authorization behavior. Invalid explicit modes fail closed.
- connect route: require exactly one active installation for the server-selected enterprise and configured suite, check canonical HTTPS origin in production, sign the existing suite/corp into test state, configure the session, then create the existing tenant-binding intent and paired cookie.
- browser-state.ts, tenant-binding-intent.ts: signed test purpose, ten-minute expiry, existing atomic intent claim with strict single use for test authorization. Same-code test retries also fail closed; formal idempotency is preserved.
- callback route: validate signature and exact cookie match, use the existing service, expire test cookie at its original path. Cookie remains host-only, HttpOnly, Secure in production, SameSite=Lax, 600 seconds, callback-only path.
- authorization-service.ts: before test callback updates credentials, lock and verify configured suite, signed corp, existing active authorization and original tenant. Reuse the existing exchange/staging/transaction mechanism. Wrong target cannot create a new installation through this test callback. No business data writes are added.
- scripts/wecom-test-reauthorization.test.js: isolated execution of actual routes, provider client, signed state, intent and authorization service with synthetic provider/database doubles.
- This record and one index entry. DATABASE_CHANGE=NONE; no dependencies, migrations, UI, login, manual-reply, DataZone runtime, deployment or CI changes.

## Verification

- Nine new isolated tests pass: official request body and ordering; nonzero/missing/string errcode rejection; formal-path preservation; identity/origin/target failures; invalid/tampered/expired/missing-cookie state; successful same-suite/corp update and exact-path cookie deletion; replay; wrong corp/suite/tenant; exchange and commit failures; expired intent and concurrent claims.
- Existing tenant-binding, real-entry routing and stale-session recovery tests: four pass. Existing third-party acceptance: PASS for its isolated scenarios, including callback deduplication, credential persistence, employee auth and tenant isolation. PostgreSQL cross-process/crash/migration scenarios deliberately not run (no isolated database started).
- Existing manual reply tests: eight pass with the two components and conversation source read directly from the frozen d322016 Git objects in memory, avoiding unrelated working-copy changes. Synthetic transport/clipboard only; not a new phone acceptance claim.
- TypeScript noEmit passes. The affected seven runtime files matched the baseline before editing; existing unrelated changes are excluded using an alternate Git index based on the fixed production commit.
- Fixture customers/knowledge/users/bindings contain 3/30/4/2 synthetic rows; byte-for-byte preservation verified. These counts do not constitute a new production database observation.

## Limits and next step

- No live set_session_info or installation submission was made. Whether Tencent currently accepts an already-installed test enterprise without uninstall remains an external acceptance condition; mocked success is not Tencent approval. Stop if Tencent requires uninstall, removal from testing, credential deletion or expanded permissions.
- The existing signed Tencent create_auth command handler remains unchanged, with its own suite verification and suite/corp persistence. The strict browser-state replay rule applies to the browser test callback; it does not redefine official webhook delivery/idempotency semantics.
- A failed local transaction preserves old local credentials but does not revert Tencent authorization. Do not promise that restoring a database restores provider state.
- Candidate only: obtain the required candidate review/publication approval through the existing process before using the new entry. After authorized publication, the administrator must open the original MarketClaw entry in a browser with the existing required platform-enterprise context, verify company/application/permissions, and perform a separately authorized confirmation. No raw standalone Tencent URL is supplied.
- No production change needs rollback now. Stable v1.4.17 remains running and its existing recovery assets are untouched.

## Related Versions and original records consulted

- 2026-10-14-datazone-runtime-v1417.md: freeze effectiveKnowledge, start/result and runtime behavior; no repeated version work.
- 2026-10-13-manual-wecom-reply.md (including v1.4.16 release): preserve the accepted manual input/generation/edit/copy path.
- 2026-10-12-marketclaw-v1415-release.md: preserve accepted reply and model behavior; do not bundle older unrelated release changes.
- 2026-10-10-wecom-toolbar-oauth-v148.md and 2026-10-10-wecom-conversation-v1410-phase1.md: preserve existing authenticated toolbar identity and enterprise context.
- 2026-09-21-v113-production-release.md: reuse staged permanent-code exchange, transaction recovery and provider/local rollback distinction.
