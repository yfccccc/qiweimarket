# RC13 security boundary root cause

## 2026-08-31 `/admin` temporary HTTPS 500 addendum

- Classification: `EDGE_PARITY_DEFECT`
- Application security defect: `false`
- RC13 image change required: `false`
- Exact failure component: Nginx Basic Auth password-file open, before proxying
- Exact server error: `open() "/run/marketclaw-rc13-final-secure-replay/basic.htpasswd" failed (13: Permission denied)`
- Nginx worker identity: `www`
- Historical temporary file layout: root-only file and non-traversable runtime path
- RC13 request received for the three failed `/admin` requests: `false`

The original temporary HTTPS replay returned 500 because its generated Basic Auth file was mode `0600` under a root-only temporary runtime path. The Nginx master could validate configuration, but its `www` worker could not traverse/read the password file when handling a request. Nginx therefore returned 500 from the Basic Auth module without opening an upstream connection. No Next.js request ID, application stack, database query, auth-session error, write or external side effect exists for those requests.

A single changed-hypothesis replay used a local-only HTTPS listener, the server's existing certificate paths, the production host/TLS/proxy behavior, explicit effective forwarded Host/port headers, and `root:www 0640` Basic Auth material under group-traversable `0750` parents. An echo backend first proved exact forwarded-header parity. RC13 then returned: unauthenticated edge `/admin` 401; Basic-authenticated/no-Session `/admin` 307; ADMIN `/admin` 200; ADMIN `/api/admin` 200; SALES `/api/admin` 403; same-tenant state 200; cross-tenant state 404. The SALES `/admin` document shell is HTTP 200 by design, then its client load receives the tested 403 and renders `当前账号无访问权限`; no management data is returned to SALES.

Both synthetic logins used Secure `marketclaw_v1_session` cookies scoped to `market.zhengmu.cn`, path `/`, SameSite=Lax. Cleanup returned synthetic rows and battle records to `0,0`; the non-synthetic ID-plus-`xmin` aggregate fingerprint was identical before and after. Temporary listeners, runtime material and vhost were removed. The production vhost and RC11 upstream hashes were unchanged.

## Earlier aggregate security-boundary decision

- Root cause: `TEST_HARNESS_FALSE_POSITIVE`
- Task final readiness at that earlier evidence point: `BLOCKED_SAFE`
- Exact assertion: `ADMIN_PAGE_APPLICATION_SESSION_THROUGH_PUBLIC_EDGE`
- Original decision timestamp: `2026-08-31T13:22:33.0709244+08:00`
- Application security defect found: `false`
- Production switch performed by this diagnosis: `false`
- Real WeCom message sent: `false`

## Exact failed assertion

```text
security_assertion_name=ADMIN_PAGE_APPLICATION_SESSION_THROUGH_PUBLIC_EDGE
request_path=/admin
request_method=GET
request_role=ADMIN
request_tenant=SYNTHETIC_TENANT_A
request_origin_mode=CORRECT_HOST_NO_ORIGIN_FIXED_SNI_PUBLIC_NGINX
expected_http_status=200
actual_http_status=401
expected_error_code=NONE
actual_error_code=NGINX_BASIC_AUTH_REQUIRED
database_before=synthetic_fixture_rows_unchanged,battle_records=0
database_after=synthetic_fixture_rows_unchanged,battle_records=0
external_side_effect=NONE
failure_timestamp=2026-08-31T13:22:33.0709244+08:00
failure_reached_nginx=true
failure_reached_rc13=false
```

## Evidence chain

1. The pre-cutover candidate ran the same immutable RC13 image and the same live API gate directly at `127.0.0.1:3213`. Authentication, build identity, ADMIN/SALES API roles, four core routes, tenant isolation, `STUDIO_TEST_HARNESS_ONLY`, manual-send boundary, callback boundary and session revocation all passed.
2. The post-cutover harness changed the base URL to the public HTTPS origin. It still asserted that `GET /admin` must return 200 with only the MarketClaw Session Cookie.
3. The reviewed shared-host vhost intentionally enables server-level Basic Auth. `/api/` and the approved WeCom sidebar paths turn it off, but `/admin` uses the generic location and is challenged before proxying.
4. Fixed-SNI edge reproduction returned HTTP 401 and a Basic challenge for `/admin`. The request reached the shared Nginx edge and did not reach RC13.
5. The old observation sampler discarded the successful stage names and mapped any nonzero full-gate exit to `authPass=false`, `coreRoutesPass=false`, `tenantIsolationPass=false`, `foreignDataLeaked=true`, and `manualSendBoundaryPass=false`. Those five values were synthetic fallback values, not five observed security failures.
6. The failure window had no RC13 application error, P2037, database error, restart, controlled 5xx, or external-message evidence. The application and database containers remained healthy.

## Reproduction note

The one authorized new synthetic candidate matrix created only `example.invalid` identities. Login returned 200 for both ADMIN and SALES. Its first version combined an HTTP loopback URL with a production Host header; curl therefore did not replay the Secure Session Cookie on later loopback requests. Those later 401/307 responses did not reach the intended role branches and are not treated as application evidence. Per the one-request-per-path constraint, they were not retried. The fixture was deleted, synthetic remaining was zero, and the non-synthetic primary-key-plus-`xmin` fingerprint was unchanged.

The corrected repository harness avoids this ambiguity by extracting the Session Cookie into a private in-memory shell variable for loopback diagnostics, never printing it, and by recording each assertion independently. Its deterministic mock acceptance verifies correct Host and Origin, no-Origin server calls, unauthenticated/SALES/ADMIN roles, same/cross tenant behavior, Fixture rejection, manual-send boundary and the expected edge Basic challenge with each path used once.

Because the authorized live path budget was exhausted by the invalid Host/Secure-Cookie construction, the corrected harness was not rerun against RC13 in this task. The original failure is resolved as a harness false positive, but final cutover readiness remains `BLOCKED_SAFE` until a separately authorized future task runs the corrected one-shot candidate matrix.

## Why this is not another category

- `REAL_SECURITY_DEFECT`: rejected. No unauthorized success, cross-tenant visibility/write, Fixture bypass, automatic send, database mutation, or external side effect was observed.
- `CONFIG_ORIGIN_MISMATCH`: rejected as the original root cause. The failed original assertion was a GET with no Origin; it was intercepted by the intentional edge Basic Auth policy, not by the application Origin branch.
- `UNRESOLVED`: rejected. The immutable candidate direct PASS, deterministic vhost behavior, fixed-SNI 401 Basic challenge, and absence of application/database side effects identify a single guaranteed failing assertion.

## Corrective action

- Application role checks use `/api/admin`.
- Public `/admin` is a separate expected edge-protection assertion and records `failure_reached_rc13=false`.
- Correct-Origin and no-Origin Studio checks are distinct.
- A single failed assertion retains its own name, expected/actual HTTP status, expected/actual error code, role, tenant, origin mode, and reachability instead of setting unrelated security signals false.
- RC13 application code, schema, Tag, Release and image remain unchanged.
