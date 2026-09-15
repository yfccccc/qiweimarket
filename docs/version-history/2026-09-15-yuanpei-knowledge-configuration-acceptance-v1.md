# YUANPEI_KNOWLEDGE_CONFIGURATION_ACCEPTANCE_V1

## Metadata

- Date: 2026-09-15
- Status: LOCAL_OWNER_CONFIGURATION_ACCEPTANCE_PASS; production unchanged
- Branch: `codex/knowledge-mvp`
- Commit: `ae20a7e6f845e3163ab267163ee49c53e33b613a`
- Modules: isolated QA deployment, real admin/sales login, enterprise knowledge configuration, intelligent reply citation

## Objective and boundary

Validate 原配精材 as the first configured MarketClaw enterprise. The acceptance scope was limited to five named materials, real administrator and sales login, explicit customer selection, the specified stability question, and a visible source citation. No feature, schema, production service, production database, proxy, or existing release asset was changed.

## Environment and result

The exact `codex/knowledge-mvp` commit was run on local port 3219 against a temporary PostgreSQL 17 database on port 55436 with an isolated anonymous Docker volume. `AUTH_MODE=required` was used with isolated QA credentials for `TENANT_001`; test-session endpoints and authentication bypasses were not used.

The administrator uploaded and viewed 企业介绍、原木工艺说明、三阶九法、常见客户问题 and 产品优势. The database contained exactly five imported tenant-scoped `KnowledgeSource` rows. The sales user logged in separately, manually selected 原木板材客户, asked “为什么你们原木板材稳定性更好？”, received a recommendation beginning with `根据《原配精材工艺介绍》`, and saw `第1段`. The same citation and location were persisted in the resulting battle record. Health returned HTTP 200.

Full evidence: [原配精材企业知识配置验收](../acceptance/marketclaw-yuanpei-knowledge-configuration-acceptance.md).

## Conclusion and cleanup

- `YUANPEI_KNOWLEDGE_CONFIG=PASS`
- `SALES_USE_CASE=PASS`
- The temporary application and database are stopped after evidence capture. The stopped QA database container and its isolated anonymous volume are retained pending separate deletion authorization; local plaintext credential files are cleared.
- Production v1.1.0 remains unchanged.

## Related Versions

- `ENTERPRISE_KNOWLEDGE_MVP_V1`
  - Relation: implementation under acceptance.
  - Effect: reused the completed MVP without code or architecture changes.
- `V110_REAL_LOGIN_ACCEPTANCE_WINDOW_V1`
  - Relation: current public production and login boundary.
  - Effect: kept the public entry and production services outside this local acceptance.
- `V110_TOMORROW_ACCEPTANCE_READINESS_V1`
  - Relation: established the earlier candidate and acceptance constraints.
  - Effect: preserved real login and isolated QA requirements.
