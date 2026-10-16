# Test authorization proxy origin fix

- Date/author: 2026-10-15 / Codex.
- Baseline: v1.4.18 / 979470d9e13091d7074d9e1965443231c1ae762a.
- Status: local targeted validation passed; no publication or production permission.
- Objective: remove the internal Next.js/public origin comparison that prevents test authorization behind the existing reverse proxy.

## Scope and security

- Only connect/route.ts runtime logic changes. The test branch validates the configured HTTPS origin and rejects local/IP hosts and decorated origins. Neither Host nor forwarded headers select the callback or grant identity. The configuration remains the authoritative callback target. No normal-install, state, cookie, provider, database, identity or callback runtime changes.
- Preserve platform administrator impersonation, exactly one active suite/tenant installation, signed suite/corp test state, same Cookie verification, expiry, single-use intent and transactional target validation. An authenticated direct request may create an intent for its own server-selected tenant; headers do not confer identity. A cookie issued on another host is not sent to the canonical callback and cannot complete that flow. Do not claim arbitrary proxy peers are authenticated or that all forged-header requests are rejected: the protected operations remain denied without their independent authorization checks.
- Existing production observations: Nginx HTTPS /api proxy replaces Host and X-Forwarded-Proto, Caddy replaces forwarded host; app has no published port, Caddy is loopback-published. Shared backend permits internal reachability, so this fix intentionally does not use proxy headers as a security credential. No proxy/network changes.
- Route-only failure diagnostics include phase, allowlisted error code and completion booleans. No raw exception, URL, state, Cookie or credential is logged. Existing 401 response remains unchanged.
- Existing dirty worktree is retained. Candidate is rooted directly at the fixed production commit using a separate Git index, excluding unrelated work. No new checkout, dependency installation, service, Docker or database started.

## Validation

- 25 targeted tests passed across test reauthorization, existing-tenant intent and platform impersonation suites; extra actual identity assertions for platform-without-enterprise-context and ordinary enterprise administrator passed on the focused rerun.
- Reauthorization suite executes actual entry/provider/state/intent/callback/authorization modules with synthetic database and transport: internal/public origins, spoofed headers and tenant query parameters, fixed callback, test_install/test_pending, missing/ambiguous installation, provider rejection, same-tenant update, wrong suite/corp/tenant, invalid Cookie/signature, expiry, replay, transaction failure and independent enterprise flow.
- TypeScript noEmit with incremental disabled passed. No full build/gate or real Tencent request; not proof of live Tencent acceptance.
- Source review: only configured origin controls redirect_uri; no incoming headers are used; normal auth flow and callback source remain unchanged. Production v1.4.18 and existing data remain untouched.

## Related Versions consulted

- 2026-10-14-test-authorization-contract-fix.md: preserve one-time exchange and durable browser renewal protection; no claim that mock provider behavior is real Tencent behavior.
- 2026-10-14-test-reauthorization-candidate.md: retain existing auth_type=1, identity/tenant binding and paired callback Cookie; replace only the incompatible origin equality.
- 2026-10-14-datazone-runtime-v1417.md: preserve unrelated DataZone/knowledge behavior and release boundaries.

## Next

Await review and explicit publication decision for the exact candidate. No push, release image or deployment performed. After a separately approved release, live test authorization and DataZone permission remain separate acceptance steps; no automatic authorization or message sending.
