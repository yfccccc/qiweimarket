# Dify Phase 1 adapter boundary

## Decision

MarketClaw will not treat Dify as the business operating-system kernel. The audited decision is `ADAPTER_CAPABILITY_LAYER`: MarketClaw remains the customer battle system of record, while Dify may later be used as a replaceable AI capability layer.

Phase 1 only creates a stable server-side contract inside MarketClaw. It does not deploy Dify, call Dify, configure a Dify API key, upload enterprise material, or upload customer data.

## Ownership boundary

MarketClaw permanently owns:

- enterprise, project, operator, customer, and lead identity;
- Enterprise WeChat context and future conversation archive sync;
- customer and chat master data;
- tenant authorization and data isolation;
- the advisor UI, customer sandbox, arsenal/material source files, and battle records;
- human send confirmation, idempotency, audit, and business state.

Dify may later provide:

- enterprise knowledge indexing;
- document chunking and retrieval;
- material recommendation with citations;
- prompt and model workflow orchestration;
- structured advisor analysis and three-level reply generation.

Every Dify result must return to MarketClaw for scope validation, schema validation, reply normalization, and UI rendering.

## Integration method

The approved future method is a MarketClaw server-side Dify API adapter:

Enterprise WeChat -> MarketClaw identifies sales/customer -> MarketClaw syncs and stores chat -> MarketClaw prepares redacted context -> MarketClaw server-side Dify Adapter -> Dify retrieval/workflow -> MarketClaw validates and normalizes output -> Advisor UI -> sales confirms manually -> MarketClaw writes battle record.

Rejected approaches:

- frontend direct access to Dify;
- Dify direct access to MarketClaw database;
- Dify writing customers, chats, or battle records;
- Dify source-code fork or second development;
- using Dify as the app shell.

The current deployment decision is `NOT_DECIDED_NOT_DEPLOY_NOW`. Cloud versus self-hosted deployment requires a separate review of cost, privacy, network, license, and operations. Dify source-code secondary development is not recommended.

## Phase 1 scope

This repository now contains only:

- MarketClaw-owned request and response schemas;
- runtime validation helpers;
- a disabled adapter that returns explicit disabled/provider-unavailable style status;
- fallback status contracts;
- guard tests proving that the adapter is closed and safe by default.

It intentionally does not include:

- database migration or Dify mapping tables;
- Docker changes;
- Dify SDK installation;
- real HTTP calls;
- `.env` or API-key changes;
- vector retrieval or knowledge sync;
- changes to current AI behavior, current material matching, page UI, or Enterprise WeChat flow.

## Commercial priority order

1. Enterprise WeChat automatic sales/customer recognition.
2. Conversation archive sync, decrypt, dedupe, and customer mapping.
3. Advisor consumes the latest effective conversation: automatic read, human send.
4. Real Dify integration for knowledge retrieval and material recommendation.
5. Evaluate whether Dify should also handle structured analysis and three-level replies.

Dify adapter construction must not pause or rewrite the Enterprise WeChat automatic-read mainline.
