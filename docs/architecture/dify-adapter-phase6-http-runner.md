# Dify Adapter Phase 6 mock-verified HTTP runner

## Decision

Phase 6 implements the provider-specific HTTP boundary described in Phase 5 without enabling a real Dify integration. `DifyHttpRunner` is disabled by default and has no implicit global HTTP transport. A caller must explicitly supply an enabled configuration and a server-side transport. MarketClaw therefore continues to run normally without Dify, endpoint, key, or network access.

The production path remains:

```text
customer -> businessPack-scoped battle-store -> local advisor analysis
-> disabled Dify provider boundary -> local result for manual confirmation
```

The test-only provider path is:

```text
synthetic redacted input -> injected mock transport -> Dify blocking envelope
-> MarketClaw response normalization -> existing schema and businessPack allowlist validation
-> accepted advisory metadata or safe local fallback
```

## Safety boundary

- No environment variables or secrets are read by the runner.
- No endpoint, API key, or transport is committed or selected by default.
- Only HTTPS endpoints are accepted, except loopback HTTP for isolated tests.
- No raw customer ID, BusinessPack ID, enterprise ID, full conversation, phone number, or email address is sent.
- MarketClaw owns dataset and material allowlists; mixed or unknown references fail closed.
- Retry count is zero.
- Provider output cannot send messages, write the database, change permissions, or replace local advisor analysis.
- `battle-store`, front-end code, Prisma schema, migrations, deployment, and database configuration are unchanged.

## Acceptance

Run `npm.cmd run test:dify-phase6`. The guard verifies disabled and incomplete configurations make no transport call, a synthetic mock response passes the existing provider normalization, unauthorized material fails closed, rate limits and malformed output map to safe fallback, sensitive input is rejected, timeout is bounded by the existing execution wrapper, telemetry excludes the key, and the real advisor entry point still preserves the local result when Dify is disabled.

Real Dify access remains a separately approved future operation requiring an approved deployment target, secret lifecycle, synthetic input corpus, published Workflow output contract, and explicit server-side transport wiring.
