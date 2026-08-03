# Dify Adapter Phase 4 provider runner boundary

## 1. What Phase 4 implements

Phase 4 adds a testable provider execution boundary for the existing Dify Adapter. It does not add real Dify network access.

Implemented modules:

- `lib/ai/dify-adapter.ts`
  - `ProviderRunner` interface
  - `DisabledProviderRunner`
  - `FakeProviderRunner`
  - `executeProviderRunner()` timeout and cancellation wrapper
  - Provider raw-result normalization
  - safe provider error mapping
  - redacted in-memory telemetry result
  - adapter entrypoint support for explicit provider injection
- `scripts/check-dify-adapter-phase4.js`
  - runtime guard for the Phase 4 provider boundary

The default product path remains disabled and uses MarketClaw's existing fallback analysis.

## 2. Call relationship

Current safe flow:

```text
analyzeCustomer()
-> runDifyAdvisorEntrypoint()
-> DisabledProviderRunner by default
-> ProviderExecutionResult
-> MarketClaw fallback preserving local AdvisorAnalysis
```

Explicit test-only flow:

```text
test script
-> runDifyAdvisorEntrypoint({ config: { providerRunner: new FakeProviderRunner() } })
-> executeProviderRunner()
-> ProviderResult normalization
-> validateDifyAdapterResponse()
-> dataset/material allowlist revalidation
-> accepted adapter metadata while local AdvisorAnalysis remains preserved
```

Future replacement point:

```text
ProviderRunner
-> FutureDifyHttpRunner
```

`FutureDifyHttpRunner` is not implemented in Phase 4.

## 3. DisabledProviderRunner behavior

`DisabledProviderRunner` is the default provider runner. It:

- performs no network call;
- reads no Dify key or endpoint;
- reads no environment variable;
- imports no Prisma or database code;
- does not simulate provider success;
- returns a stable `disabled` provider result;
- remains fallback eligible;
- produces no user-visible exception;
- does not change local analysis output.

If adapter config declares `enabled: true` without explicitly providing a provider runner, the adapter still returns a safe provider-unavailable fallback. This preserves the Phase 2 boundary that a real provider implementation must be explicitly supplied.

## 4. FakeProviderRunner purpose

`FakeProviderRunner` is only for automated tests and controlled local verification. It is never the default provider.

It supports deterministic scenarios:

- success;
- delayed success;
- timeout;
- cancellation;
- thrown exception;
- invalid response;
- unknown dataset;
- unknown material;
- empty material allowlist failure;
- blank material id;
- invalid material id type;
- mixed valid and invalid materials;
- unavailable;
- rate limited;
- configuration error.

Fake data uses obvious test labels and contains no real customer information, real API key, real endpoint, production tenant id, database id, or persistent side effect.

## 5. Timeout and cancellation

`executeProviderRunner()` accepts a timeout budget and optional parent `AbortSignal`.

Rules:

- a pre-aborted signal returns `cancelled`;
- an in-flight abort returns `cancelled`;
- timeout aborts the provider execution signal and returns `timeout`;
- timeout and cancellation use distinct safe error codes;
- late provider success after timeout is not accepted;
- thrown provider errors are mapped to safe internal errors;
- fallback remains single and deterministic.

The exported default timeout constant is `DEFAULT_DIFY_PROVIDER_TIMEOUT_MS`. Tests may pass shorter budgets for fast verification.

## 6. Error mapping

Provider statuses are mapped to MarketClaw-safe statuses and error codes:

- disabled -> `PROVIDER_DISABLED`
- timeout -> `PROVIDER_TIMEOUT`
- cancelled -> `PROVIDER_CANCELLED`
- unavailable -> `PROVIDER_UNAVAILABLE`
- rate limited -> `PROVIDER_RATE_LIMITED`
- invalid response -> `PROVIDER_INVALID_RESPONSE`
- scope violation -> `PROVIDER_SCOPE_VIOLATION`
- configuration error -> `PROVIDER_NOT_CONFIGURED`
- internal error -> `PROVIDER_INTERNAL_ERROR`

The adapter never returns stack traces, absolute paths, raw provider messages, API keys, endpoints, full input content, or full authorization lists.

## 7. Normalization and revalidation

Fake provider success still passes through the same boundary expected for a future real provider:

1. provider returns a raw result;
2. `normalizeProviderRawResult()` validates MarketClaw response shape;
3. `validateDifyAdapterResponse()` enforces schema;
4. `allowedDatasetIds` are exact-match revalidated;
5. `allowedMaterialExternalIds` are exact-match revalidated;
6. mixed valid and invalid material references reject the entire provider result;
7. failed validation enters safe fallback.

Dify-native fields are not exposed to `battle-store` or front-end code.

## 8. Redacted telemetry

Phase 4 telemetry is an in-memory object returned in the provider execution result for tests and future internal observation. It is not sent to any telemetry platform.

Allowed fields:

- requestId
- traceId
- provider
- status
- safeErrorCode
- latencyMs
- timeoutMs
- fallbackUsed
- referencedDatasetCount
- referencedMaterialCount
- validationPassed
- configurationVersion

Forbidden fields:

- API key
- endpoint
- full prompt
- full customer chat
- phone number
- customer name
- address
- full authorization ID lists
- raw provider response
- database connection information
- stack trace

## 9. Fallback

Provider fallback applies to:

- disabled;
- not configured;
- timeout;
- cancelled;
- unavailable;
- rate limited;
- invalid response;
- schema mismatch;
- scope violation;
- internal error.

Fallback does not:

- call the provider again;
- make a network request;
- write to the database;
- modify customer state;
- change Enterprise WeChat behavior;
- change material recommendation defaults;
- expose raw provider errors.

## 10. Default path unchanged

Without explicit `FakeProviderRunner` injection:

- Dify remains disabled;
- local `AdvisorAnalysis` is preserved;
- material recommendation defaults are preserved;
- Enterprise WeChat behavior is preserved;
- no front-end protocol changes are introduced;
- no new user-visible fields are added.

The Phase 4 guard verifies this default behavior.

## 11. Tests and guards

Phase 4 adds `scripts/check-dify-adapter-phase4.js`, which verifies:

- DisabledProviderRunner default behavior;
- FakeProviderRunner success path;
- dataset and material authorization revalidation;
- mixed-scope rejection;
- timeout and cancellation;
- safe error mapping;
- telemetry redaction;
- no provider network implementation;
- no Prisma access in the provider boundary;
- no ProviderRunner reference from front-end files;
- default local analysis preservation.

Existing Phase 1 and Phase 2 guards remain valid.

## 12. Not implemented in Phase 4

Phase 4 explicitly does not implement:

- real Dify HTTP runner;
- real endpoint;
- real API key;
- Dify SDK;
- Dify app id;
- Dify workflow id;
- external connectivity test;
- Dify deployment;
- environment variable template;
- database or Prisma migration;
- Docker or deployment change;
- front-end Dify switch;
- production enablement.

## 13. Rollback

This phase is independently reversible because it is limited to the adapter boundary, a dedicated guard script, and this document. Reverting the Phase 4 commit restores the Phase 3 state without requiring database, deployment, front-end, or Dify changes.

## 14. Future real HTTP runner replacement point

The future real runner should implement the existing `ProviderRunner` interface and be injected server-side into `runDifyAdvisorEntrypoint()`.

Before that phase, MarketClaw still needs:

- official Dify Workflow API response envelope confirmation;
- final timeout/retry/rate-limit behavior;
- secret storage decision;
- Cloud versus self-host decision;
- privacy and retention due diligence;
- no-network guard update that distinguishes approved future HTTP code from accidental HTTP code.
