# MarketClaw RC9 WeCom security cutover runbook

RC9 is an immutable security release based on RC8. Its only application change is strict GET/POST WeCom callback authentication, AES decryption, ReceiveId/CorpID validation, bounded XML-envelope handling, retry-safe acknowledgement, and redaction tests. It does not add event business processing, a second callback URL, a schema migration, customer assignment, automatic sending, or another tenant.

## Required configuration

The RC9 application requires `WECOM_CALLBACK_TOKEN`, `WECOM_ENCODING_AES_KEY`, and `WECOM_CORP_ID` (or the compatibility name `WECOM_RECEIVE_ID`) through the root-owned production secret file. Values must never appear in Git, Compose output, command arguments, screenshots, ordinary logs, or evidence. RC5 remains at `127.0.0.1:3202`; RC9 is dark-deployed through the existing shared profile at `127.0.0.1:3210` using the immutable RC9 digest.

## Dark gate

Before any console or Nginx change, verify image digest and OCI labels, health/readiness, shared database topology, nine migrations, RC5 rollback availability, valid/invalid GET, valid encrypted POST, invalid POST signature rejection, wrong AES rejection, wrong receiver rejection, malformed/oversized body rejection, duplicate no-write behavior, log redaction, and unchanged protected-table/Action Log fingerprints.

The single canonical production callback remains `/api/wecom/command`. `/api/wecom/events` is a compatibility route and is not registered separately in the WeCom console. A genuine WeCom encrypted POST must be observed and pass signature, AES, and CorpID validation before public cutover.

## Cutover and rollback

Snapshot and hash the MarketClaw vhost. Atomically change only the confirmed 22 MarketClaw proxy targets from `127.0.0.1:3202` to `127.0.0.1:3210`, run `nginx -t`, and reload only after success. Preserve certificates, Basic Auth, headers, routes, all other vhosts, PM2 services, databases, and Skywood.

For any callback, authentication, tenant isolation, database, Provider, resource, or unrelated-service failure, restore the exact pre-cutover vhost, run `nginx -t`, reload, and verify RC5 public service. Do not restore the database automatically, stop RC5, delete RC9 evidence, or patch production source.

Public success requires 90 minutes of one-minute sampling with no critical failure and continuous RC5 rollback readiness.
