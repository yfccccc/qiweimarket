# ENTERPRISE_KNOWLEDGE_MVP_V1

## Metadata

- Date: 2026-09-15
- Status: LOCAL_MVP_ACCEPTANCE_PASS; production unchanged
- Branch: `codex/knowledge-mvp`
- Modules: administrator UI/API, `KnowledgeSource` service, deterministic retrieval, intelligent reply grounding, citation UI, acceptance scripts

## Objective and baseline

Complete one flow for tomorrow's TENANT_001 preparation: an administrator uploads one TXT/Markdown enterprise source and an intelligent reply reads and cites it. The baseline v1.1.0 had a `KnowledgeSource` schema but no administrator upload, runtime retrieval, tenant data, or citation display. The production v1.1.0 image and running services were not changed.

## Changes

- Added a default-off `MARKETCLAW_KNOWLEDGE_MVP_ENABLED` gate.
- Added a bounded administrator upload/list UI and API for pasted text, `.txt`, and `.md`.
- Enforced server-derived enterprise identity, UTF-8, non-empty content, 256KB maximum, SHA-256 identity, duplicate rejection, and `lifecycle=imported`.
- Reused the existing tenant Project and `KnowledgeSource` schema without a migration. A minimal `knowledge-v1` Project is created for each enterprise on first upload; no release or Arena feature is activated.
- Added enterprise-scoped deterministic Chinese-fragment/keyword retrieval, capped at three source citations.
- Added source-grounded reply attribution and visible source/paragraph citations while leaving the prior reply result intact after the added source paragraph.
- Added permanent mocked-HTTP, actual PostgreSQL, and browser acceptance scripts.

## Results

The required `原配精材工艺介绍` / `你们原木板材为什么稳定？` flow passed through a real browser and isolated PostgreSQL. Upload, database write, retrieval, citation display, duplicate rejection, maximum-three citation limit, and tenant A/B isolation passed. Production build, TypeScript, scope guard, customer context, approved-source classification, P0 factual grounding, Fast Sales, and visible-output metadata checks passed.

Two pre-existing baseline assertions remain unrelated and unchanged: the BusinessPack test expects a UI phrase absent before this task, and the internal-metadata test rejects an existing `理解，` reply opening. No unrelated fix was added.

Full evidence: [Enterprise Knowledge MVP acceptance](../acceptance/marketclaw-knowledge-mvp-acceptance.md).

## Current conclusion, risk, and rollback

The MVP is locally ready for review as a new candidate. It is not present in v1.1.0 production. Exact duplicate prevention uses a serializable transaction because the requested no-migration boundary precludes a new database unique constraint. The feature is fully inactive when the flag is false. Roll back by disabling the flag or reverting this branch; no existing knowledge, BusinessPack, production asset, or schema needs modification.

## Related Versions and records actually read

- `V110_REAL_LOGIN_ACCEPTANCE_WINDOW_V1`
  - Relation: current production and public-entry state.
  - Effect: kept the v1.1.0 image, production containers, login boundary and rollback assets untouched.
- `V110_LOGIN_REQUIREMENTS_READY_V1`
  - Relation: current admin/sales tenant identity.
  - Effect: reused server-side application identity and did not add or bypass authentication.
- `V110_TOMORROW_ACCEPTANCE_READINESS_V1`
  - Relation: current candidate and acceptance boundary.
  - Effect: performed only isolated local QA and made no public-entry or production change.
- `CONTENT_SUPPLY_TO_MARKETCLAW_NONPROD_INTEGRATION_V1`
  - Relation: existing enterprise material safety and lifecycle.
  - Effect: retained manual-use, tenant and no-auto-send boundaries without extending its external content platform.
- `MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1`
  - Relation: the current intelligent reply and tenant-safe sales workflow.
  - Effect: added knowledge evidence after the existing reply selection and preserved customer, BusinessPack and manual-send behavior.
- `V110_FIXED_IMAGE_OWNER_ACCEPTANCE_V1`
  - Relation: immutable v1.1.0 acceptance baseline.
  - Effect: treated material capability as a new branch feature and did not alter the accepted fixed image.
