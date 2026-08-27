# WeCom third-party application evolution plan

## Decision boundary

RC9 does not apply for, publish, or activate a WeCom third-party application. Start with 3–10 individually approved direct tenant connections to prove product value, permission needs, event semantics, isolation, support cost, credential rotation, and failure handling. Move to a service-provider application only when repeated direct onboarding becomes the dominant operational risk and the event model is stable.

Signals for evolution include consistent tenant demand, repeatable installation/consent steps, mature tenant-connection management, monitored idempotent inbox processing, documented offboarding, support ownership, and a justified commercial/compliance model. A desire to avoid manual configuration by itself is insufficient.

## Third-party identity and authorization boundaries

- `suite_id` identifies the provider application suite; it is not a tenant, CorpID, or end-user identity.
- `suite_ticket` is periodically pushed by WeCom and is a rotating secret input used to obtain a `suite_access_token`. It must be authenticated, encrypted at rest, monitored for freshness, and excluded from logs.
- `suite_access_token` is short-lived provider authorization. Cache it with strict expiry, scope, and refresh controls; never expose it to clients or use it as a tenant credential.
- An enterprise authorization installation creates the durable relationship between the suite and an authorized CorpID. The permanent authorization information is tenant-scoped and must be encrypted, revocable, auditable, and bound to exactly one Enterprise.
- CorpID identifies the authorizing enterprise, while application/agent identifiers and visible scope define what the installed application may access. None of these replace MarketClaw tenant authorization.

## Callback, OAuth, and permission model

Provider mode separates instruction callbacks (suite tickets and authorization lifecycle) from enterprise data callbacks, but both use authenticated encrypted envelopes, replay/idempotency protection, bounded payloads, receiver validation, and tenant resolution before business parsing. No callback may infer a tenant only from user-controlled payload fields.

OAuth maps an authenticated WeCom member to a tenant-scoped MarketClaw member identity. Validate state/nonce, authorization installation, CorpID, visible scope, member status, and role mapping. Do not allow one CorpID installation or OAuth subject to cross an Enterprise boundary.

Interface permissions and visible scope are explicit least-privilege grants. Detect grant changes, administrator revocation, member departure, application uninstall, authorization expiry, and API license loss. Disable affected access safely without disrupting other tenants, and retain a minimal immutable audit record.

## Required platform capabilities before provider launch

- Tenant connection administration with encrypted credential storage and rotation.
- Authenticated event inbox with idempotency keys, retry scheduling, dead-letter review, and replay controls.
- Callback observability, redacted audit logs, per-tenant rate limits, and incident isolation.
- OAuth/member identity mapping, visible-scope reconciliation, departed-member handling, and authorization lifecycle jobs.
- Tenant-scoped export, suspension, deletion, and legal retention workflows.
- Security review of suite credential custody, provider operations, availability, data processing terms, and billing/license boundaries.

## Phased evolution

1. **Direct pilot (3–10 tenants):** validate value and event contracts with manual controlled onboarding.
2. **Operational hardening:** deliver the P1 foundation, measure callback volume/failures, and prove repeatable rotation/offboarding.
3. **Provider prototype:** use non-production enterprises and a separate security review; do not reuse production direct credentials.
4. **Service-provider approval:** complete WeCom review, interface-license planning, customer consent, support, compliance, and commercial readiness.
5. **Controlled migration:** migrate one tenant at a time with dual-readiness checks, explicit consent, verified rollback, and no cross-tenant credential reuse.

## Backlog classification

### P1 foundation

- Tenant connection management page.
- Credential rotation and invalidation alerts.
- Event inbox, idempotency, retries, and dead-letter handling.
- Audit logging and callback monitoring.
- OAuth/WeCom sidebar member identity mapping.
- Permission-scope reconciliation and departed-member handling.
- Tenant suspension, data export, and deletion workflows.

### P2 expansion

- Customer assignment fields.
- Automated enterprise installation.
- Third-party service-provider application review and launch.
- Interface licensing and commercial billing.
- Bulk tenant initialization.
