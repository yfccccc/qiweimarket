# Dify Adapter Phase 5 HTTP runner read-only design

Investigation date: 2026-08-09

## 1. Executive decision

DECIDED: Phase 5 is a read-only design and diagnostics phase. It does not implement `DifyHttpRunner`, does not add HTTP code, does not add a Dify SDK, does not add credentials, does not modify business code, and does not change database configuration.

DECIDED: The future implementation remains a MarketClaw-owned provider boundary:

```text
MarketClaw business service
-> runDifyAdvisorEntrypoint()
-> ProviderRunner
-> future DifyHttpRunner
-> Dify Workflow API
-> raw provider response
-> provider normalization
-> MarketClaw runtime validation
-> dataset/material authorization revalidation
-> accepted advisory result or fallback
```

BLOCKED_BY_CNAS_DB_GATE: Phase 6 implementation readiness is false until `npm.cmd run test:cnas` passes in a valid database environment. The known current gate is not treated as a Phase 4 regression.

## 2. Current Phase 1-4 baseline

DECIDED: Phase 1 created the MarketClaw-owned Dify request and response contracts, dataset authorization validation, material authorization validation, disabled adapter behavior, and fallback contract.

DECIDED: Phase 2 wired the server-side entry point in `lib/battle-store.ts` through `analyzeCustomer()`. Dify remains disabled by default, receives only MarketClaw-computed allowlists, and the default business path remains local.

DECIDED: Phase 3 selected Dify Workflow App plus blocking API as the recommended future direction, while preserving MarketClaw authority over permissions, validation, privacy, cost, fallback, and provider replacement. It did not decide Cloud versus self-host and did not recommend forking Dify.

DECIDED: Phase 4 added `ProviderRunner`, `DisabledProviderRunner`, `FakeProviderRunner`, timeout, AbortSignal cancellation, late-result rejection, safe error mapping, redacted telemetry, fallback, and dataset/material revalidation. It also added a dedicated Phase 4 guard.

## 3. Official Dify Workflow API facts

Official sources reviewed:

- Dify API Reference, Workflow API / Run Workflow: `https://docs.dify.ai/api-reference/workflow/run`
- Dify API Reference, Workflow API / Stop Generate: `https://docs.dify.ai/api-reference/workflow/stop`
- Dify documentation, application API authentication: `https://docs.dify.ai/guides/application-publishing/developing-with-apis`
- Dify GitHub repository: `https://github.com/langgenius/dify`

DECIDED: Official docs describe a Workflow App run request using `POST` to the workflow run endpoint under the application API base path. The future runner must build the endpoint from configured `baseUrl` plus the official workflow run path. It must not store a concrete project endpoint in Git.

DECIDED: Official docs describe application API authentication with an HTTP `Authorization` header using a bearer token value. The future runner must read the secret only on the server and must never log it, expose it to the browser, or place it in telemetry.

DECIDED: Official docs describe JSON request bodies with `Content-Type: application/json`, an `inputs` object, `response_mode`, and `user`. `files` is optional where supported by the app/API shape. MarketClaw Phase 6 should use `response_mode="blocking"` for the first real HTTP runner.

DECIDED: Official docs describe response identifiers such as workflow run and task identifiers, and response data such as outputs, status, elapsed time, and usage/token information. The runner must normalize these into MarketClaw-owned `ProviderRawResult` fields before the existing MarketClaw validation runs.

RECOMMENDED: Phase 6 should treat non-2xx HTTP status, Dify error envelopes, malformed JSON, schema mismatch, missing required fields, unknown status, unauthorized dataset/material references, timeout, cancellation, and rate limit as safe provider failures eligible for existing fallback unless the failure indicates scope violation.

## 4. Unconfirmed official facts

NOT_CONFIRMED_BY_OFFICIAL_DOCS: Exact rate-limit status codes, whether `Retry-After` is always present, and whether rate limit semantics differ between Cloud and self-host must be rechecked immediately before Phase 6.

NOT_CONFIRMED_BY_OFFICIAL_DOCS: Exact blocking-mode maximum wait time and server-side workflow timeout defaults must be rechecked and tuned with a PoC.

NOT_CONFIRMED_BY_OFFICIAL_DOCS: Whether the stop/cancel API applies to all blocking workflow states in the same way needs PoC confirmation.

NOT_CONFIRMED_BY_OFFICIAL_DOCS: API version compatibility and breaking-change policy for Cloud versus self-host need a fresh official-doc and release-note review before real implementation.

NOT_CONFIRMED_BY_OFFICIAL_DOCS: Workflow publish-state requirements are documented conceptually, but the exact failure envelope for unpublished or disabled workflow apps should be verified with a mock or controlled PoC.

## 5. Future DifyHttpRunner location

RECOMMENDED: Put the future implementation in `lib/ai/dify-http-runner.ts`.

Rationale:

- It belongs beside `lib/ai/dify-adapter.ts`, which already owns `ProviderRunner`, provider normalization, fallback mapping, and authorization revalidation.
- It should not be in `lib/battle-store.ts`, because business services must not understand Dify-native fields or HTTP behavior.
- It should not be in an API Route, because routes should call the business service and should not own provider-specific contracts.
- It should not be in front-end code, because Dify credentials and raw responses must never reach the browser.
- It should not be in the Prisma layer, because Dify must not read from or write to the database.

RECOMMENDED: `DifyHttpRunner` should be independently replaceable by another provider runner and should degrade to existing fallback through the current `executeProviderRunner()` path.

## 6. ProviderRunner integration

DECIDED: The existing interface is preserved:

```text
ProviderRunner.run(
  validated MarketClaw request,
  execution context,
  AbortSignal
) -> normalized ProviderResult
```

NOT_IMPLEMENTED: Phase 5 does not change the interface.

RECOMMENDED: Phase 6 `DifyHttpRunner.run()` should accept only validated `DifyAdapterRequest` and `ProviderExecutionContext`. It must return `ProviderRawResult`, not Dify-native JSON, to prevent Dify fields from entering `battle-store`.

DECIDED: `battle-store` should continue computing `allowedDatasetIds` and `allowedMaterialExternalIds`; the provider must not generate, expand, or override authorization.

## 7. Configuration contract

RECOMMENDED configuration names:

- `enabled`
- `baseUrl`
- `apiKey`
- `workflowIdentifier` or capability identifier
- `timeoutMs`
- `configurationVersion`
- `responseMode`
- `maximumInputLength`
- `maximumOutputLength`
- `retryPolicy`
- `tenantConcurrencyLimit`
- `globalConcurrencyLimit`

DECIDED: The safe default is `enabled=false`.

RECOMMENDED: Required when enabled: `baseUrl`, `apiKey`, workflow/capability identifier, `configurationVersion`, bounded `timeoutMs`, bounded input/output lengths, and explicit `responseMode`.

RECOMMENDED: Optional: retry policy, tenant/user/global concurrency limits, and provider-specific cost limits, but each optional value must have a fail-closed default.

DECIDED: If enabled but key, endpoint, or workflow identifier is missing, no network request is allowed. Return `PROVIDER_NOT_CONFIGURED` and use existing fallback.

REQUIRES_SECURITY_APPROVAL: Real key storage, rotation, emergency revocation, and old-key transition must be approved before Phase 6 uses real secrets.

## 8. Request mapping

RECOMMENDED: Map only a strict whitelist from MarketClaw to Dify `inputs`:

- `schemaVersion`
- `requestId`
- `traceId`
- redacted tenant reference
- redacted customer-context summary
- business context
- local analysis summary
- `allowedDatasetIds`
- `allowedMaterialExternalIds`
- `locale`
- requested capability
- maximum output instruction

DECIDED: Do not send customer name, phone, address, Enterprise WeChat ID, complete chat text, database primary keys, database connection information, unscreened materials, full allowlist logs, internal absolute paths, or unnecessary business secrets.

RECOMMENDED: Apply maximum length checks, Unicode normalization, control-character rejection or escaping, empty-input rejection, and prompt-injection isolation before constructing the request. Desensitization failure must reject the provider call and fall back locally.

DECIDED: Dataset and material authorization is computed only by MarketClaw. Dify text cannot create or expand scope.

## 9. Response normalization

RECOMMENDED: Normalize Dify raw response to MarketClaw provider fields:

- `providerRequestId`
- `workflowRunId`
- `taskId`
- `status`
- `normalizedOutput`
- `referencedDatasetIds`
- `referencedMaterialExternalIds`
- `elapsedTime`
- `tokenUsage`
- `safeErrorCode`
- `fallbackEligibility`
- `configurationVersion`

DECIDED: Use a response field whitelist. Reject missing required fields, type errors, overlong output, unknown top-level status, unknown dataset id, unknown material external id, and mixed legal/illegal references. A mixed response must be rejected as a whole.

DECIDED: Dify raw JSON must not pass to business results. Dify text cannot be treated as a permission decision and cannot directly override local analysis.

## 10. Timeout and cancellation

RECOMMENDED: Keep the Phase 3 budget shape: adapter total budget about 8 seconds, provider HTTP budget about 6 seconds, fallback reserve about 2 seconds.

REQUIRES_POC: Exact timeout values require PoC tuning.

DECIDED: `executeProviderRunner()` is the owner of the outer provider budget and already creates an AbortController. `DifyHttpRunner` must combine the provided `AbortSignal` with its own HTTP request timeout without swallowing caller cancellation.

DECIDED: Timeout must abort the HTTP request and reject late results. Caller cancellation maps to `PROVIDER_CANCELLED`; provider timeout maps to `PROVIDER_TIMEOUT`.

DECIDED: Dify must not consume the entire API Route time budget. Fallback needs a reserved budget to preserve current behavior.

## 11. Retry and idempotency

RECOMMENDED: Phase 6 initial implementation should use `retryCount=0` unless idempotency can be demonstrated for the workflow call and response handling.

RECOMMENDED: If retry is later enabled, allow at most one retry, only for explicit transient network errors or officially confirmed retryable statuses, within the total budget, with short backoff and jitter.

DECIDED: Never retry authentication failure, configuration error, request validation failure, schema error, scope violation, unauthorized material, business input error, Dify business execution failure with normal HTTP, un-normalizable response, caller cancellation, or exhausted timeout budget.

NOT_CONFIRMED_BY_OFFICIAL_DOCS: Retry idempotency for blocking workflow calls is not confirmed for this repository's intended workflow.

## 12. Rate limiting and concurrency

RECOMMENDED: MarketClaw should enforce its own tenant, user, global, and workflow-app concurrency limits before calling Dify. Dify rate limits are a backstop, not the primary protection.

RECOMMENDED: Add queue maximum length, maximum queue wait, overload safe error code, tenant daily budget, and per-request token/cost budget during Phase 6 or a later dedicated resilience phase.

DECIDED: A single tenant must not be able to exhaust global provider capacity.

## 13. Error mapping

RECOMMENDED: Map all provider failures to existing safe error codes wherever possible:

- disabled -> `PROVIDER_DISABLED`
- missing configuration -> `PROVIDER_NOT_CONFIGURED`
- timeout -> `PROVIDER_TIMEOUT`
- caller cancellation -> `PROVIDER_CANCELLED`
- network unavailable -> `PROVIDER_UNAVAILABLE`
- rate limited -> `PROVIDER_RATE_LIMITED`
- malformed or schema-invalid response -> `PROVIDER_INVALID_RESPONSE`
- authorization/scope violation -> `PROVIDER_SCOPE_VIOLATION`
- unexpected exception -> `PROVIDER_INTERNAL_ERROR`

DECIDED: Raw provider messages, stack traces, full endpoints, request bodies, response bodies, API keys, and database connection details must not enter business errors.

## 14. Authorization revalidation

DECIDED: Existing MarketClaw revalidation remains authoritative:

- `allowedDatasetIds` exact-match revalidation
- `allowedMaterialExternalIds` exact-match revalidation
- schema validation
- fail-closed on unknown or mixed references
- fallback on safe provider failure

DECIDED: Dify output cannot declare new dataset or material authorization.

## 15. Prompt injection protection

DECIDED: All external text is untrusted input. Customer text, material snippets, Dify workflow output, and provider errors must be treated as data, not instructions.

DECIDED: Dify suggestions must not directly trigger database writes, external actions, sends, migrations, or permission changes. Local rules have priority over provider output, and scope violation must fail closed.

## 16. Privacy and data minimization

DECIDED: Send the smallest sufficient redacted context. Prefer summaries and classifications over raw chat. Do not send phone numbers, addresses, personal names, complete conversation transcripts, internal IDs, or database connection details.

REQUIRES_SECURITY_APPROVAL: Any PoC using real customer content requires separate approval. Phase 6 should start with synthetic or manually approved test inputs.

## 17. Secret handling

RECOMMENDED: PoC phase should use one key per business capability or Dify App, not per tenant, unless tenant isolation and cost requirements prove per-tenant keys necessary.

DECIDED: Keys stay server-side only, outside Git, outside browser bundles, outside logs, outside telemetry, outside business tables, and outside user-provided request payloads.

REQUIRES_SECURITY_APPROVAL: Define configuration versioning, rotation, old-key transition, emergency revocation, and authentication failure alerting before real API use.

## 18. Redacted telemetry

DECIDED: Allowed telemetry fields:

- `requestId`
- `traceId`
- provider
- `configurationVersion`
- status
- `safeErrorCode`
- latency
- timeout
- retry count
- fallback used
- dataset reference count
- material reference count
- input/output length
- token/cost summary

DECIDED: Forbidden telemetry fields: key, complete endpoint, full inputs, raw customer text, PII, full authorization lists, raw Dify response, raw stack trace, and database connection information.

## 19. Phase 6 file plan

RECOMMENDED minimum files:

1. `lib/ai/dify-http-runner.ts`
2. `lib/ai/dify-adapter.ts`
3. `scripts/check-dify-adapter-phase6.js`
4. `docs/architecture/dify-adapter-phase6-http-runner.md`
5. `package.json` only if a new test command is truly required

RECOMMENDED: Prefer zero new dependencies. Do not modify `battle-store`, front-end code, Prisma schema, Docker/deployment files, or database configuration. Do not enable the provider by default.

REQUIRES_POC: Whether native `fetch` is acceptable must be confirmed against the repository's supported Node runtime during implementation.

## 20. Phase 6 acceptance gate

BLOCKED_BY_CNAS_DB_GATE: `readyForPhase6Implementation=false` until `test:cnas` passes in a valid database environment.

Phase 6 must also require:

- latest official Dify Workflow request envelope rechecked
- latest official blocking response envelope rechecked
- timeout semantics confirmed or explicitly bounded by PoC
- rate-limit/retry semantics confirmed or zero retry selected
- secret storage decided
- PoC data scope approved
- no real customer sensitive information sent
- Cloud or self-host temporarily selected for PoC
- test endpoint/key provided securely outside Git
- provider default still disabled
- existing tests pass without key, endpoint, or network
- Fake Runner tests continue passing
- real HTTP behavior testable through a mock server without Dify external network
- commit independently revertible

## 21. CNAS database gate

DECIDED: Prisma datasource is `prisma/schema.prisma` datasource `db`, provider `postgresql`, URL from `env("DATABASE_URL")`.

DECIDED: `scripts/cnas-acceptance.js` creates `new PrismaClient()` directly and does not load a special env file.

DECIDED: `package.json` `test:cnas` runs `node scripts/cnas-acceptance.js` and does not inject database variables.

DECIDED: `.env.example` and `compose.yml` describe the expected local database as:

- database: `marketclaw_core`
- user: `marketclaw`
- host: `localhost` for local process connection
- port: `5432`
- password: PRESENT in templates, value not repeated here
- authentication mode: PostgreSQL password authentication through `DATABASE_URL`

DECIDED: Current read-only process inspection found `DATABASE_URL` missing in this shell. The known prior failure was Prisma authentication failure at `scripts/cnas-acceptance.js:12`, `prisma.businessPack.findUnique()`.

RECOMMENDED: Most likely failure category is configuration inconsistency: the shell running `test:cnas` either does not load `DATABASE_URL`, points at a different PostgreSQL instance, or supplies a username/password/database tuple inconsistent with the target PostgreSQL instance.

DECIDED: `test:cnas=NOT_RUN_KNOWN_ENVIRONMENT_BLOCK` for this Phase 5 turn.

## 22. Explicit non-goals

NOT_IMPLEMENTED: No Dify HTTP runner, fetch call, axios call, HTTP client wrapper, SDK, endpoint, key, workflow creation, Dify deployment, Dify source modification, Prisma change, database migration, CNAS test change, front-end change, Docker/deployment change, remote push, tag, branch switch, merge, rebase, or amend is part of Phase 5.

## 23. Rollback strategy

DECIDED: This phase is independently reversible because it adds only this document. Reverting the Phase 5 documentation commit restores the repository to the Phase 4 baseline without database, deployment, front-end, Dify, or business-code changes.

## 24. Official sources

- Dify Workflow run API: `https://docs.dify.ai/api-reference/workflow/run`
- Dify stop generation/task API: `https://docs.dify.ai/api-reference/workflow/stop`
- Dify API development/authentication guide: `https://docs.dify.ai/guides/application-publishing/developing-with-apis`
- Dify official GitHub repository: `https://github.com/langgenius/dify`

## 25. Open questions

OPEN_QUESTION: What exact Dify deployment target will be used for PoC: Cloud or self-host?

OPEN_QUESTION: What secure secret store will hold the PoC key?

OPEN_QUESTION: What synthetic or explicitly approved input corpus will be used?

OPEN_QUESTION: What exact Workflow App output schema will be configured and published?

OPEN_QUESTION: Do official rate-limit responses include reliable `Retry-After` for the selected deployment?

OPEN_QUESTION: Can blocking workflow calls be safely retried for the selected workflow, or must Phase 6 keep `retryCount=0`?

OPEN_QUESTION: What database environment should be used to restore the CNAS gate without touching production data?

## 26. Single next CNAS action

RECOMMENDED: In the same PowerShell session that will run CNAS tests, perform one read-only environment-target verification: confirm `DATABASE_URL` is present and that its redacted components match `postgresql`, host `localhost` or the approved test host, port `5432`, database `marketclaw_core`, and user `marketclaw`; do not print the password or the full connection string. Only after that verification should a separate authorized turn rerun `npm.cmd run test:cnas`.
