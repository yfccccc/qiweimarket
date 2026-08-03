# Dify Adapter Phase 2 entry point design

## Current call chain

The current customer battle analysis path is:

1. `components/battle-console.tsx` posts the selected customer, business pack, and communication text to `app/api/battle/analyze/route.ts`.
2. The route validates the MarketClaw application identity and calls `analyzeCustomer()` in `lib/battle-store.ts`.
3. `analyzeCustomer()` resolves the business pack, loads the authorized customer and published arsenal items through Prisma, and calls the local deterministic `analyzeCommunication()` function.
4. The response returns the existing `AdvisorAnalysis` shape to the browser. Material recommendation remains `recommendedArsenalIds`, owned by MarketClaw.

Enterprise WeChat routes use the same `BattleConsole` and do not call any Dify-specific code. Draft preparation remains `app/api/channel/draft/route.ts`, with `automaticSendEnabled=false` and `remoteCallMade=false`.

## Candidate entry points

| Candidate | Decision | Reason |
| --- | --- | --- |
| React components | Rejected | Browser code must not know Dify exists and must never receive Dify credentials or native Dify structures. |
| API routes | Rejected for Phase 2 | Routes should keep speaking MarketClaw business contracts and not become provider-selection code. |
| Prisma/data access layer | Rejected | Dify must not access or influence database reads/writes, tenant authorization, or source-of-truth decisions. |
| `analyzeCommunication()` | Rejected | This is the deterministic local analyzer and should remain pure and provider-agnostic. |
| `analyzeCustomer()` after local analysis | Selected | It is server-side, already has MarketClaw-authorized customer/business-pack/material scope, can call a disabled adapter without changing output, and can revalidate any future adapter response before returning to business code. |

## Selected entry point

The selected Phase 2 entry point is the service boundary inside `analyzeCustomer()` after local analysis and before returning `AdvisorAnalysis`.

Phase 2 implementation may call a MarketClaw-owned helper in `lib/ai/dify-adapter.ts`. That helper must:

- receive MarketClaw-authorized `allowedDatasetIds`;
- receive MarketClaw-authorized `allowedMaterialExternalIds`;
- build the Phase 1 request contract with redacted context only;
- select the disabled adapter by default;
- validate successful adapter responses before business use;
- return the unchanged local analysis when the adapter is disabled, unavailable, invalid, or throws.

## Explicitly excluded positions

The front end, Enterprise WeChat channel adapter, draft route, Prisma client, database schema, Docker files, deployment configuration, and environment variable templates are not entry points in this phase.

## Adapter direction

MarketClaw calls the adapter. The adapter never calls MarketClaw's database and never writes customers, chats, materials, or battle records. Dify native response structures stay inside the adapter boundary.

## MarketClaw authorization sources

In Phase 2:

- `allowedMaterialExternalIds` comes from the published arsenal items already loaded by MarketClaw for the current `enterpriseId` and `businessPackId`.
- `allowedDatasetIds` is supplied by MarketClaw as a scoped placeholder derived from the current business pack. Real external dataset IDs require a later explicit mapping design and are not introduced now.

Dify cannot declare which datasets or materials are authorized.

## Validation locations

Request validation occurs before a provider runner is called. Response validation occurs before any successful adapter response can be considered usable by business code.

Disabled, unavailable, thrown, or invalid adapter results must fail closed and preserve the existing local `AdvisorAnalysis`.

## Disabled behavior and fallback

The default adapter remains disabled. In the default path:

- no network request is created;
- no Dify key or endpoint is read;
- no external client is initialized;
- no extra database access is created by the adapter;
- the returned `AdvisorAnalysis` remains byte-for-byte equivalent to the current local analysis contract.

Fallback statuses are local adapter metadata only; they are not exposed to browser UI in Phase 2.

## Error isolation and logging

Phase 2 does not add production logging. Future logs must redact API keys, endpoints, complete allowlists, customer PII, raw chat text, absolute paths, and database connection strings.

## Future replacement point

A real Dify HTTP adapter can later replace the disabled runner behind the same MarketClaw-owned interface. That future work must be separately reviewed for privacy, network, cost, timeout, retry, deployment, and license boundaries.

## Not in this phase

Phase 2 does not implement Dify deployment, real Dify API calls, API key reads, endpoint reads, SDK installation, workflow IDs, dataset writes, document upload, vector retrieval, database migrations, Docker changes, UI configuration, monitoring, billing, or Enterprise WeChat business switching.

## Rollback

Rollback is independent: remove the Phase 2 helper call and tests while keeping Phase 1 contract if desired. Since the default path returns the existing local analysis, rollback does not affect database schema, UI contracts, or Enterprise WeChat behavior.

## Test strategy

Tests must prove:

- the default entry point chooses the disabled adapter;
- the default path preserves existing analysis output;
- allowed dataset and material lists are passed into the adapter request;
- invalid dataset/material responses are rejected before business use;
- adapter exceptions fall back safely;
- no front-end direct Dify access, Prisma access, Dify endpoint, key, SDK, Docker, or migration is introduced.

## Impact

Phase 2 does not change the current AI output, material recommendation result, Enterprise WeChat behavior, database schema, or browser protocol.
