# Dify Adapter Phase 3 real provider runner design

## 1. Executive decision

DECIDED: MarketClaw should use Dify as an optional `ADAPTER_CAPABILITY_LAYER`, not as the customer battle system kernel.

RECOMMENDED: The first real provider runner should target a Dify Workflow app in blocking mode, behind the existing MarketClaw server-side adapter boundary. Workflow is preferred because the current `analyzeCustomer()` integration is a single server-side analysis request that needs deterministic inputs, structured outputs, and no persistent Dify conversation state.

NOT_IMPLEMENTED: This phase does not create a real HTTP runner, Dify app, Dify dataset, secret, endpoint, environment variable, SDK dependency, database table, Docker change, or front-end switch.

REQUIRES_OFFICIAL_RECHECK: Dify API fields, app capabilities, limits, and streaming event details may change. Recheck the official API reference before Phase 4 implementation.

## 2. Current baseline

DECIDED:

- Phase 1 commit `1da1b2a8086464ba80d842ee7506a717392bfd02` added MarketClaw-owned Dify request/response contracts, runtime validation, dataset/material allowlist validation, disabled adapter behavior, fallback statuses, and a Phase 1 guard.
- Phase 2 commits `1915a3b791711cb1c88010b68489325948977dc8` and `e856e9fad3f1185529e48c231255196be065ac72` selected `lib/battle-store.ts` `analyzeCustomer()` after local analysis as the service-side entry point.
- Current default behavior still returns the local `AdvisorAnalysis`; Dify adapter metadata is not exposed to UI.

## 3. Official Dify capability findings

Official docs reviewed on 2026-08-04:

- Dify documentation index: https://docs.dify.ai/llms.txt
- Dify reverse invocation App interfaces: https://docs.dify.ai/en/develop-plugin/features-and-specs/advanced-development/reverse-invocation-app
- Dify introduction: https://docs.dify.ai/guides/knowledge-base/retrieval
- Dify predefined error handling: https://docs.dify.ai/zh/cloud/use-dify/build/predefined-error-handling-logic
- Dify knowledge request rate limit: https://docs.dify.ai/versions/3-0-x/zh/user-guide/knowledge-base/knowledge-request-rate-limit
- Dify official GitHub README: https://github.com/langgenius/dify
- Dify official license: https://github.com/langgenius/dify/blob/main/LICENSE

Official facts:

- Dify provides App interfaces for Chat, Workflow, and Completion-style applications; Chatbot, Agent, and Chatflow share a chat interface, while Workflow and Completion have separate interfaces.
- Dify supports both blocking and streaming style app calls in the documented interfaces.
- The chat interface has `query`, `inputs`, `response_mode`, optional conversation state, and a `user` identifier.
- The workflow interface has `inputs`, `response_mode`, and a `user` identifier.
- Dify includes RAG pipeline, workflow, agent, model management, and observability capabilities.
- Dify official GitHub states Cloud, self-hosting, and enterprise options exist; self-host quick start uses Docker Compose.
- Dify knowledge operations and app/workflow knowledge queries are subject to documented request-rate limits in at least the referenced versioned docs.
- Dify workflow node error handling supports default failure behavior, default values, and failure branches.
- Dify license text has additional conditions, including multi-tenant source-code operation restrictions without written authorization.

MarketClaw architecture judgments:

- MarketClaw should not use Dify Agent as the first real runner because autonomous tool behavior is too broad for the current deterministic customer-battle boundary.
- MarketClaw should not directly use Dataset/Retrieval APIs as the first real runner because this would couple business logic to Dify knowledge structures and bypass app-level orchestration.
- MarketClaw should keep Dify native fields inside provider normalization and continue validating MarketClaw-owned schemas before business use.

REQUIRES_OFFICIAL_RECHECK before Phase 4:

- Current API field names and response envelopes for Workflow app execution.
- Current blocking timeout behavior and streaming event schema.
- Current rate-limit response semantics and retry headers.
- Current Cloud versus self-host feature/limit differences.
- Current dataset metadata filtering and retrieval API behavior if Phase 4 scope expands beyond Workflow app execution.

## 4. Application type comparison

### Workflow app

RECOMMENDED:

- Best fit for a single service-side `advisor_analysis` call with explicit `inputs`.
- Easier to map MarketClaw fields to named workflow inputs than to persistent conversation state.
- Easier to require structured output and deterministic validation.
- Suitable for no-conversation calls from `analyzeCustomer()`.
- Can orchestrate knowledge retrieval, LLM analysis, material matching, and output formatting inside Dify while MarketClaw remains the authority.

Risk:

- Workflow response shape and node outputs must be normalized; Dify raw output must never pass through.
- Long-running workflow behavior requires timeout and cancellation design.

### Chatflow / Chatbot / chat app

Alternative:

- Useful if the product later needs Dify-managed multi-turn conversation state.
- Official docs place Chatbot, Agent, and Chatflow under the chat interface shape.

Rejected for Phase 4 first implementation:

- Current `analyzeCustomer()` does not need Dify conversation memory.
- Dify conversation IDs would introduce additional tenant isolation, retention, and deletion obligations.
- It increases the chance that Dify becomes a secondary chat store.

### Agent

Rejected:

- Autonomous tool use creates a wider permission and cost surface.
- Non-deterministic tool selection is a poor fit for Phase 4's minimal, reversible runner.
- It can blur the boundary where MarketClaw owns authorization and business state.

### Completion / Text Generator

Alternative but not preferred:

- Simpler than Workflow, but weaker for explicit multi-step material retrieval, analysis, and output shaping.
- Could be revisited if the first real need is only text generation without knowledge orchestration.

### Dataset / Retrieval API directly

Rejected for Phase 4:

- It would tie MarketClaw to Dify dataset internals too early.
- It bypasses Dify app-level orchestration and moves more matching logic back into MarketClaw.
- It risks making Dify dataset IDs and retrieval behavior part of the business contract.

## 5. Recommended Dify application type

recommendedApplicationType=Workflow App

alternativeApplicationType=Completion/Text Generator for pure text generation only

rejectedApplicationTypes=Agent; direct Dataset/Retrieval API; Chatflow/Chatbot as first implementation

DECIDED: Use Workflow app first, with Dify as a replaceable provider runner behind MarketClaw-owned contracts.

Decision premises:

- MarketClaw remains the source of customer, chat, material, tenant, and battle-record truth.
- Dify receives only redacted, whitelisted, task-specific context.
- Dify output is advisory until MarketClaw validates schema and revalidates authorization.
- Disabling Dify restores current local analysis behavior.

## 6. Provider Runner architecture

recommendedRunnerLocation=Future TypeScript module under `lib/ai/`, behind the existing `runDifyAdvisorEntrypoint()` provider runner interface.

RECOMMENDED future flow:

MarketClaw business service -> MarketClaw adapter entry point -> ProviderRunner interface -> FutureDifyHttpRunner -> Dify Workflow API -> Dify raw response -> provider-level normalizer -> MarketClaw runtime validator -> authorization revalidator -> accepted advisory result or safe fallback.

Module roles:

- `DifyAdapter`: existing MarketClaw contract and entry point.
- `ProviderRunner`: future interface that receives a validated `DifyAdapterRequest`.
- `DisabledProviderRunner`: current default behavior.
- `FutureDifyHttpRunner`: future HTTP implementation, not created in Phase 3.
- `ProviderConfig`: future server-only config object; no real values in Git.
- `ProviderResultNormalizer`: converts raw Dify output to MarketClaw response shape.
- `RuntimeValidator`: existing schema validation functions.
- `AuthorizationRevalidator`: existing dataset/material allowlist checks.
- `SafeFallback`: current local-analysis preservation.
- `RedactedTelemetry`: future structured, content-free telemetry interface.

Required boundary:

- `lib/battle-store.ts` must never receive Dify native response fields.
- Provider Runner must never import Prisma.
- Provider Runner must never generate or expand authorization allowlists.

## 7. Request mapping

RECOMMENDED mapping from MarketClaw to Dify Workflow inputs:

- `requestId`: generated by MarketClaw per call.
- `traceId`: current adapter trace correlation ID.
- `tenantRef`: irreversible or controlled MarketClaw tenant reference, not a customer-facing name.
- `businessPackRef`: controlled business-pack reference.
- `user`: non-sensitive operator/session reference scoped to the Dify app.
- `businessContext`: short business-pack summary.
- `customerAnalysisContext`: redacted stage, need, blockers, and current conversation summary.
- `datasetIds`: MarketClaw-authorized dataset references only.
- `materialExternalIds`: MarketClaw-authorized material references only.
- `locale`: current locale, initially `zh-CN`.
- `schemaVersion`: MarketClaw output schema version.
- `timeoutBudgetMs`: provider budget for this call.

Default forbidden outbound fields:

- full raw customer chat;
- customer name, phone number, address;
- Enterprise WeChat user identifiers;
- database primary keys unless explicitly converted to internal-only references;
- internal absolute paths;
- unscreened business materials;
- data not needed for the current task.

RECOMMENDED privacy mode:

- field whitelist first;
- redaction layer before provider call;
- maximum content length per field;
- recent-context truncation;
- reject call if redaction fails;
- never log full prompt.

## 8. Response normalization

RECOMMENDED provider-normalized shape before MarketClaw validation:

- `providerRequestId`
- `status`
- `normalizedOutput`
- `referencedDatasetIds`
- `referencedMaterialExternalIds`
- `usageSummary`
- `latencyMs`
- `safeErrorCode`
- `fallbackReason`
- `providerMetadata`

Strict provider metadata whitelist:

- provider name;
- app configuration version;
- response mode;
- safe run identifier;
- token/cost estimates if available;
- timing values.

Forbidden response behavior:

- no raw Dify JSON pass-through;
- no Dify prompt/node internals to business layer;
- no stack trace to business layer;
- no unknown fields accepted automatically;
- no unknown material added to recommendations;
- no direct overwrite of local analysis unless later explicitly accepted by MarketClaw validation and product policy.

## 9. Authorization boundary

DECIDED: MarketClaw owns authorization.

Rules:

- MarketClaw computes `allowedDatasetIds` and `allowedMaterialExternalIds` for every call.
- Provider Runner consumes allowlists but cannot create, expand, cache, or infer them.
- Dify output material references are rechecked by exact match.
- Dify text is not evidence of permission or factual truth.
- Tenant isolation must be enforced structurally by MarketClaw allowlists, not prompt text.

## 10. Timeout and retry

recommendedTimeoutStrategy=total adapter budget 8s; provider HTTP timeout 6s; reserve at least 2s for validation and local fallback; values must be rechecked against host API-route limits before implementation.

Three timeout layers:

1. MarketClaw overall API budget: recommended 10s maximum for the advisor route.
2. Provider Runner budget: recommended 6s initial timeout.
3. Fallback budget: reserve 2s for validation, fallback, and response serialization.

Design requirements:

- Use cancellation signal when user/request is cancelled.
- Abort provider work on timeout.
- Do not let retry double the total request budget.
- Streaming is not used in Phase 4 first implementation.

recommendedRetryStrategy=maximum one retry only for transient network reset, temporary provider unavailable, or official retryable rate-limit response; no retry for auth, schema, permission, unknown material, invalid request, or business input errors.

Retry details:

- exponential backoff with jitter, e.g. 200-500ms;
- retry only if remaining budget is sufficient;
- use request idempotency/correlation ID;
- never retry unsafe or already accepted business writes.

## 11. Circuit breaker and fallback

recommendedCircuitBreakerStrategy=tenant-scoped circuit breaker with global safety cap.

RECOMMENDED:

- Track failure counts per tenant and provider app configuration.
- Open circuit after 5 provider failures within 5 minutes for the same tenant/app.
- Half-open after 2 minutes with one trial call.
- Keep a global cap to prevent infrastructure-wide meltdown.
- Do not let one customer trigger global Dify disablement.

Fallback:

- preserve local analysis;
- preserve local material recommendations;
- return safe provider status internally;
- do not expose Dify error details to UI by default.

## 12. Concurrency and rate limits

recommendedConcurrencyStrategy=MarketClaw-side tenant/user/app concurrency limits before Dify calls.

Design:

- per-tenant concurrent provider calls: start with 2-5;
- per-user short-window limit: start with 3 calls/minute for advisor analysis;
- provider app global cap: start with 10 concurrent calls;
- reject or fallback when overloaded;
- do not rely only on Dify official rate limits.

OPEN_QUESTION: Final numeric limits require expected traffic and commercial plan data.

## 13. Blocking versus streaming

recommendedApiMode=blocking

Reason:

- Current `analyzeCustomer()` is a single server-side request returning a complete `AdvisorAnalysis`.
- No front-end protocol change is allowed before real streaming.
- Blocking is simpler to validate fully before business use.
- Streaming partial responses cannot be safely accepted until the complete schema and authorization checks pass.

Future streaming reconsideration:

- only when front-end protocol changes are approved;
- only after partial response cancellation, reconnection, incomplete validation, and fallback timing are designed.

## 14. Authentication and secret management

recommendedSecretScope=one server-side key per Dify app or per business capability for Phase 4 PoC; tenant-specific keys may be considered after deployment due diligence.

recommendedSecretStoragePrinciple=server-side controlled secret injection or Secret Manager; no Git, no browser, no database business table, no user request body, no logs.

Key rotation design:

- support old/new key overlap;
- record only key fingerprint/config version in telemetry;
- alert on auth failure spikes;
- emergency revoke without code deploy;
- never include secret value in errors.

## 15. Privacy and data minimization

recommendedPrivacyMode=redacted-minimum-context only.

Data classes:

- Allowed directly: locale, schema version, task name, non-sensitive business-pack reference, authorized material IDs.
- Must be redacted: current customer conversation summary, customer stage/need/blockers, sales notes.
- Forbidden by default: phone, name, address, Enterprise WeChat IDs, complete raw chat, internal paths, database connection data.
- Requires extra authorization: private knowledge-base content upload, long conversation transcripts, pricing strategy, store-specific confidential data.

Retention:

- Dify Cloud and self-host retention, logs, backups, admin access, deletion behavior, and downstream model processing all require deployment due diligence.

## 16. Tenant isolation

tenantIsolationDesigned=true

Rules:

- tenant isolation cannot rely on prompt instructions;
- dataset/material allowlists are recomputed per call by MarketClaw;
- conversation/run IDs must not be reused across tenants;
- provider must not cache cross-tenant authorization results;
- telemetry must be partitionable by tenant without content leakage.

## 17. Logging and observability

loggingRedactionDesigned=true

Allowed telemetry:

- requestId, traceId, tenant reference hash, provider, app configuration version, status, latency, timeout, safe error code, token/cost estimates, fallback used, citation/material counts, validation result.

Forbidden telemetry:

- secret, full endpoint query, full prompt, full chat, phone, name, address, full allowlists, raw Dify response, stack trace with content, database connection strings.

MarketClaw safe error codes:

- `PROVIDER_DISABLED`
- `PROVIDER_NOT_CONFIGURED`
- `PROVIDER_TIMEOUT`
- `PROVIDER_UNAVAILABLE`
- `PROVIDER_RATE_LIMITED`
- `PROVIDER_AUTH_FAILED`
- `PROVIDER_INVALID_RESPONSE`
- `PROVIDER_SCOPE_VIOLATION`
- `PROVIDER_SCHEMA_MISMATCH`
- `PROVIDER_CANCELLED`
- `PROVIDER_COST_LIMIT`
- `PROVIDER_FALLBACK_USED`

## 18. Cost control

costControlDesigned=true

Cost model:

- Dify platform plan cost;
- downstream model token cost;
- retrieval/rerank cost;
- network/infra cost;
- self-host operations and backup cost;
- logging/storage cost;
- retry cost;
- tenant-level attribution.

Protection:

- per-call maximum budget;
- per-tenant daily budget;
- per-user rate limit;
- prompt/input/output length limits;
- fallback when budget exceeded;
- separate test and production budget configuration.

## 19. Cloud versus self-host decision framework

cloudVsSelfHostDecisionStatus=NOT_DECIDED_REQUIRES_POC_AND_DUE_DILIGENCE

Dify Cloud:

- faster start and less operations;
- external data processor and network dependency;
- requires privacy, retention, support, pricing, and compliance review.

Dify self-host:

- stronger deployment control;
- requires Docker/infra/backup/security patching/upgrade/high-availability ownership;
- license and multi-tenant restrictions require legal review.

REQUIRES_DEPLOYMENT_DUE_DILIGENCE:

- data location;
- log retention;
- backups;
- model provider secondary processing;
- admin access;
- deletion capability;
- cost and rate limits;
- license terms.

sourceForkRecommended=false

DECIDED: Do not fork Dify unless official capabilities demonstrably cannot meet a core requirement and legal/ops review approves it.

## 20. Phase 4 implementation blueprint

recommendedPhase4Path=Implement provider runner abstraction and Fake Runner first; do not implement real HTTP first.

phase4ShouldUseRealHttp=false

Phase 4 should include:

- `ProviderRunner` interface;
- `DisabledProviderRunner`;
- `FakeProviderRunner`;
- server-only config object with no real values;
- timeout wrapper;
- cancellation support;
- response normalizer;
- safe error mapper;
- redacted telemetry interface;
- unit/runtime tests;
- no-network guard;
- default-path parity guard.

Phase 4 should not include:

- Dify deployment;
- real key;
- real endpoint;
- real Dify app creation;
- real dataset upload;
- front-end switch;
- database schema change;
- production enablement.

## 21. Acceptance criteria

phase4AcceptanceCriteriaDefined=true

- default disabled;
- runs without secret;
- runs without network;
- timeout testable;
- cancellation testable;
- invalid response rejected;
- scope violation rejected;
- fallback testable;
- telemetry redaction testable;
- no Prisma import in provider runner;
- no browser bundle exposure;
- existing analysis result unchanged by default;
- Enterprise WeChat behavior unchanged;
- independently reversible.

## 22. Explicit non-goals

NOT_IMPLEMENTED:

- no real Provider Runner;
- no HTTP client;
- no SDK;
- no Dify app/dataset creation;
- no Dify deployment;
- no environment variable or package changes;
- no Prisma or Docker changes;
- no front-end changes;
- no production rollout.

## 23. Open questions

OPEN_QUESTION:

- Exact Dify Workflow API response envelope for the version used in PoC.
- Official timeout/rate-limit headers and retry semantics for the selected deployment.
- Whether Dify Cloud retention and model-provider routing meet MarketClaw privacy requirements.
- Whether self-host license terms permit the intended tenant topology.
- Final numeric budgets for tenant/user concurrency and cost.

## 24. Official source references

Official sources used:

- Dify Docs index: https://docs.dify.ai/llms.txt
- App interfaces: https://docs.dify.ai/en/develop-plugin/features-and-specs/advanced-development/reverse-invocation-app
- Dify introduction: https://docs.dify.ai/guides/knowledge-base/retrieval
- Error handling: https://docs.dify.ai/zh/cloud/use-dify/build/predefined-error-handling-logic
- Knowledge request rate limit: https://docs.dify.ai/versions/3-0-x/zh/user-guide/knowledge-base/knowledge-request-rate-limit
- Dify GitHub README: https://github.com/langgenius/dify
- Dify license: https://github.com/langgenius/dify/blob/main/LICENSE

NOT_CONFIRMED_BY_OFFICIAL_DOCS in this Phase 3 pass:

- Exact production timeout limits for the selected app endpoint.
- Exact current rate-limit headers.
- Exact Cloud retention and deletion guarantees.
- Exact self-host feature differences for the intended commercial topology.

## 25. Rollback and replacement strategy

rollbackIndependent=true

Rollback strategy:

- Phase 3 is documentation-only and can be reverted without code changes.
- Future provider implementation must remain replaceable behind `ProviderRunner`.
- Disabling provider config must restore the existing local `AdvisorAnalysis`.
- Dify can be replaced by another provider if the provider normalizes into the same MarketClaw-owned contract and passes the same authorization revalidation.
