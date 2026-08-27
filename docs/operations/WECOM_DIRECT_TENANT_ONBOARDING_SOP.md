# WeCom direct tenant onboarding SOP

## Scope and tenancy

This procedure is for the controlled direct-connection pilot. One external company maps to one MarketClaw `Enterprise`/tenant. 创始记 is reserved as Tenant 001. Every tenant owns its own WeCom CorpID, application permissions, callback Token, EncodingAESKey, and opaque `tenantConnectionId`; credentials may never be shared across tenants.

All tenants use the same reviewed MarketClaw application and deployment. Do not copy the server, codebase, database schema, or callback implementation for each company. Tenant isolation is mandatory at authentication, callback resolution, database reads/writes, logs, exports, and operational tooling.

## Connection identity and callback URL

Generate `tenantConnectionId` from at least 128 bits of cryptographically secure randomness and encode it as an opaque URL-safe value. It must not contain a company name, CorpID, sequential number, or another guessable identifier. The canonical future callback shape is:

`https://market.zhengmu.cn/api/wecom/callback/{opaqueTenantConnectionId}`

The connection record binds the opaque identifier to exactly one Enterprise and expected CorpID. Reject an encrypted message when the URL connection, decrypted ReceiveId/CorpID, or enabled tenant does not match. Tenant 001 may retain the approved single canonical compatibility URL during RC9; migration to the opaque route requires a separately reviewed release and a controlled console update.

## Secret handling

- Generate Token and 43-character EncodingAESKey with a cryptographically secure generator.
- Store credentials encrypted at rest through the approved secret-management mechanism; restrict plaintext staging files to owner-only permissions and delete them after use.
- Never store credentials in Git, Compose YAML, frontend code, ordinary logs, screenshots, tickets, chat, command history, database exports, or callback URLs.
- Logs may contain only a request ID, opaque tenant connection ID, event type, result code, and a non-reversible truncated fingerprint.
- Rotation changes the complete Token/AESKey pair, updates the inactive application instance first, verifies GET and encrypted POST, then updates the WeCom console and active instance. Revoke the old pair after parity and rollback readiness are proven.

## Onboarding sequence

1. **Business approval:** record the company, legal administrator, data owner, intended visible scope, permitted event categories, retention policy, and offboarding contact.
2. **Tenant creation:** create one Enterprise and an opaque tenant connection in an isolated transaction. Do not import real customers yet.
3. **Administrator confirmation:** have the company administrator confirm CorpID, application identity, visible scope, API permissions, and callback ownership through an approved authenticated channel.
4. **Credential provisioning:** generate tenant-specific credentials, encrypt them at rest, and expose plaintext only to the controlled console-entry workflow.
5. **GET verification:** configure the single canonical callback, require valid signature, AES decryption, and ReceiveId/CorpID match. Invalid signatures and wrong receivers must be non-2xx.
6. **POST protocol verification:** send an encrypted no-side-effect synthetic event. Verify signature before decryption and receiver identity before business parsing. Confirm protected-table and Action Log fingerprints are unchanged.
7. **Real event verification:** observe one genuine WeCom encrypted POST created by an explicit reversible administrator test action. Do not send messages or mutate customer data automatically.
8. **Isolation acceptance:** prove the tenant cannot read or address another Enterprise by page, API, ID, slug, callback connection, or BusinessPack. Test both positive and negative paths.
9. **Enablement:** activate the tenant connection only after security, permissions, callback, monitoring, backup, and rollback gates pass. Bind formal members and import customers only under a separate approved initialization run.
10. **Operational monitoring:** alert on invalid signatures, decryption failures, receiver mismatch, duplicate storms, dead-letter growth, credential expiry/rotation dates, and disabled authorization.

## BusinessPack policy

Multiple projects inside one company use separate `BusinessPack` records under that Enterprise. Customer sharing between BusinessPacks is denied by default and requires explicit company authorization, documented purpose, data scope, and acceptance tests. Cross-company sharing is prohibited.

## Rotation, suspension, export, and deletion

- **Rotation:** use dual-instance verification and a short, audited overlap; never reuse an exposed pair.
- **Suspension:** disable the tenant connection first, reject new callbacks, preserve immutable audit evidence, and do not affect other tenants.
- **Export:** require the tenant data owner, scope the export to that Enterprise, encrypt the artifact, record its checksum and expiry, and verify that no other tenant data is present.
- **Deletion:** require explicit legal/business authorization, a verified export or documented waiver, retention checks, and a tenant-scoped deletion plan. Never use broad database cleanup.
- **Offboarding:** revoke WeCom authorization, delete or disable stored credentials, verify callbacks are rejected, close monitoring alerts, and retain only approved audit metadata.

## Required evidence

Record release tag/digest, tenant connection fingerprint, CorpID-match result, GET/POST status codes, real-event observation timestamp, isolation results, protected-table fingerprints, secret residual counts, operator approvals, and rollback outcome. Evidence must never include plaintext credentials, encrypted request bodies, signatures, cookies, authorization codes, customer payloads, or message content.
