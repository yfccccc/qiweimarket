# Content Supply → Arsenal, non-production v1

Status: implementation under verification; not a production rollout or real-material authorization.

## Contract and ownership

The machine-verifiable contract is `lib/integration/arsenal-envelope-v1.ts`, profile
`1.0-marketclaw`. The source repository carries the identical file; the cross-repository
E2E compares normalized bytes and prints its SHA-256. Unknown fields/versions fail closed.
No media, raw audio, chat, source document, credentials or personal-information fields
are accepted. This profile supports sales cards, objection exercises, reply basis and
usage scenarios; it does not create another CMS, customer database or messaging system.

`assetId` is the upstream logical asset, `assetVersion` its immutable approved version.
`deliveryId` and `idempotencyKey` identify a stable upstream delivery/event. Retries retain
both identifiers and body. `checksum` hashes canonical JSON without the checksum field.
The separate content identity excludes delivery/lifecycle metadata but includes all
facts, evidence, approval, scope and validity. Facts are never inferred or re-approved
by MarketClaw. Planning targets must not be rewritten as achievements.

Delivery semantics are at-least-once with stable idempotency, not network exactly-once.
PostgreSQL uniqueness and transaction-scoped advisory locks serialize deliveries,
versions, withdrawal and human actions. Duplicate receipts are stable; an older version
cannot replace a newer version. Updates become new Arsenal drafts and supersede previous
recommendations. Withdrawal/expiry disables use while retaining immutable history.
Time-based eligibility applies even before a terminal event arrives.

## Runtime boundary

Intake is disabled unless `CONTENT_SUPPLY_INTAKE_MODE=HTTP_NONPROD` and
`MARKETCLAW_RUNTIME_MODE=NONPROD`. `DATABASE_URL` must name a localhost QA database.
`CONTENT_SUPPLY_MAPPINGS` is a runtime-only JSON array with `sourceTenantId`,
`enterpriseId`, `businessPackId`, `enabled`, `secret`. Each source tenant needs a distinct
cryptographically random secret (generate 48 random bytes, base64url encode in memory).
Never paste secrets into commands, repository files, logs, screenshots or reports.
Mapping uses existing enabled BusinessPacks; a source tenant is not an enterprise ID.
Do not reuse production credentials. No default mapping or default secret exists.

POST `/api/integrations/content-supply/v1/assets` uses its own service authentication,
not a browser session. Headers: `x-content-timestamp`, `x-content-nonce`,
`x-content-body-sha256`, `x-content-signature`. HMAC-SHA256 covers uppercase method,
exact path, timestamp, nonce and raw-body SHA-256, joined with newlines. Comparison is
constant-time; timestamp tolerance is 60 seconds; nonce hashes are persisted for 120
seconds with a unique constraint. Nonces are consumed even for invalid signed contracts.
Bodies are capped at 128 KiB, read deadline 5 seconds; media fields are rejected rather
than fetched. Errors expose codes only. No service secret/body is written to audit.

## Existing Arsenal workflow

Only a draft is created. An existing admin must check fact/usage boundaries and explicitly
review in the existing Arsenal page. Sales cannot read draft fact bodies. Only published,
reviewed, active, currently valid assets from enabled packs enter scenario ranking.
No-match remains no-match; integration does not lower the existing relevance threshold.
Scenario ranking is the existing engine, not a new content recommendation engine.

The dedicated copy action rechecks eligibility server-side and obtains a short-lived
actor/tenant/asset-bound operation. Clipboard completion does not itself record use.
Only the subsequent explicit human confirmation records `COPIED_NOT_SENT` audit.
No BattleRecord, send event, WeCom request, chat reading or message is generated.
Generic admin writes and generic action-log use of imported assets are rejected.
Project Arena snapshots exclude imported assets to avoid freezing revocable authorization.
Fact/envelope/review and transport/audit histories have database mutation guards.

## Verification and safe recovery

`npm ci`; `npm run db:generate`; `npm run db:migrate`; `npm run lint`;
`npx next typegen`; `npx tsc --noEmit`; `npm run build`;
`npm run test:content-supply`; run the existing repository regression suite.
The new database test creates and drops only its random `qa_cs_*` schema.
The source `test:cross-marketclaw` runs both actual Next applications over localhost,
random QA credentials, separate SQLite/PostgreSQL data, existing login, admin review,
scenario recommendation, clipboard confirmation, update, withdrawal and screenshots.
It does not use Fake Consumer or any real material. Successful test output is not
evidence of production readiness or external deployment.

New migration is additive. Keep prior migrations/tags unchanged. Rollback application
code and disable intake; retain source/transport/audit rows. Do not drop historical data
or reverse constraints to make rollback convenient. No server deployment is authorized.
QA processes and temporary credentials/databases must be removed after validation.

The Yuanpei meeting document is excluded: its authorization is DIGITAL_STORE-only.
The sole subsequent business gate is explicit MarketClaw real-material authorization.
