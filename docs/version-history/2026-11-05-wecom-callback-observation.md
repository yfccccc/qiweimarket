# WECOM_CALLBACK_OBSERVATION_V1429

Date/author: 2026-11-05 Asia/Shanghai / Codex. Status: LOCAL_HTTP_VALIDATED; cloud checks and deployment pending.

Objective: obtain credential-free evidence for Yuanpei's real Tencent URL verification, then continue formal authorization and employee phone login. The owner explicitly approved the minimal application logging patch and a formal revised release. This is not Tencent, authorization or phone acceptance.

## Baseline and actual evidence

Main: `77cce8a38b52766683277b16c1f394d693bebb4e`. Production: v1.4.28, application `9199211c02ec3845fa53680e0790b69322243c69`, digest `sha256:da50dd84506ad28a7346dfb19c64c32cefde146d2f4fdfaf16f43d79e0afea24`.

Both Nginx callback locations -> `marketclaw_active` -> `127.0.0.1:3254` -> MarketClaw Caddy -> `app:3000` on the existing edge network. Nginx HTTP access logging is off; another server block's log is not this domain's evidence. Caddy access logging is absent. Both containers use Docker local logging, 10 MiB / five files. No other business logs were read.

Unsigned public GET probes returned `400 MISSING_PARAMETERS`: events 50.72 ms, command 26.86 ms. Command correlation `a91935a3-fed3-4649-aa4c-d16fa3130d66` matched its application failure log; events GET had no diagnostic. These are route observations, not Tencent verification or a Tencent latency guarantee. Missing logs do not prove missing requests.

## CHANGE_SCOPE / DATABASE_CHANGE

- Runtime: only the two GET handlers and the existing callback logger. Add events routing and success logging; generated correlation ID, timestamp, fixed path/method, allowlisted result/phase, HTTP code and handler elapsed time. Preserve protocol statuses/bodies; add correlation headers and no-store.
- Both POST implementations, signature/AES/receiver adapter, authorization state machine, tenant protection, dependencies, model and Compose/proxy configuration remain unchanged. `DATABASE_CHANGE=NONE`; no data, permissions or authorization state changes.
- Extend existing protocol acceptance. Bind CI and Release Gate to a new exact eleven-file scope, with negative scope/dependency tests. No check removed or skipped; old profiles unchanged.
- Verified runtime commit: `45707c5711024ad66b70f9a3ec75dd8f452db1ad`. Scope baseline is main above. Later runtime drift or extra/missing files remain rejected. Fetch reported an unrelated historical v1.3.1 tag mismatch; it was not force-updated.

## Actual local validation

- Existing callback protocol contracts PASS; sixteen additional paired-route diagnostic scenarios PASS: success, signature, receiver, decryption, missing/invalid parameters, missing configuration and repeated success.
- TypeScript no-emit PASS; production build PASS using a synthetic localhost database URL, with no production database access.
- Four real local production-mode HTTP requests PASS (success and bad signature on each route). Exact plaintext echo/error JSON preserved; unique response IDs match logs. Token/AES, nonce, ciphertext, receiver, plaintext echo, fake AuthCode and Cookie markers absent from logs. Worker disabled; local server stopped after validation. `PASS_TEST`, not Tencent evidence.
- Local client times: events 973/268 ms, command 19/12 ms including cold startup effects. Do not infer Tencent production timing.
- Byte comparison confirms both POST handler bodies and authentication/decryption/schema files unchanged.

A Caddy-only logging alternative was not activated: local same-version download was unavailable and Docker was not running; no infrastructure was started. Proxy logs alone cannot distinguish signature failure from receiver rejection. Reusing the application logger is the smaller direct fix. Production proxy configuration remains unchanged.

## Release boundaries and rollback

Cloud checks, immutable v1.4.29 artifact and production switch remain pending. Production stays v1.4.28; no Tencent validation requested for this patch and no exchanged record consumed. The consumed capacity exception applies only to the completed v1.4.28 deployment, not automatically to v1.4.29. Any further exception must bind the new version, final SHA and digest. Retain verified backup, migration evidence and v1.4.28 rollback image. Application rollback must not restore or overwrite the database or authorization history.

After deployment, verify diagnostic correlation/redaction before exactly one real Tencent URL validation. Handler elapsed time is distinct from proxy/network time; never log raw request or response payloads. Formal conversion remains the existing platform-enterprise session and formal button. Verify installation before re-add; require real employee phone acceptance.

## Related Versions / original records read

- `2026-11-05-v1428-deployment-repair`: keep deployed identity, consumed exception and data protections distinct from the new revision.
- `2026-11-01-pr92-ci-scope`: separate exact candidate profile; do not loosen historical scopes.
- `2026-11-01-wecom-formal-transition-database`: preserve cancellation ordering and verified browser binding; no auth logic change.
- `2026-10-28-wecom-callback-ack-recovery`: reuse the fixed-field logger; preserve durable ACK and worker behavior. Its command-only failure logging explains this evidence gap.

Original records and relevant source were read before editing. No new authorization or recovery mechanism was introduced.
