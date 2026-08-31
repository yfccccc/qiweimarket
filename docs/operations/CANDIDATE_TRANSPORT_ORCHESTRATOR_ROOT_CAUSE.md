# Candidate Transport and Orchestrator State Propagation Root Cause

## Prior curl exit 7

The retained candidate runner constructed this request contract:

```properties
request_scheme=https
request_host=market.zhengmu.cn
request_port=38443
curl_resolve=market.zhengmu.cn:38443:127.0.0.1
curl_connect_to=NONE
```

The temporary configuration test returned PASS, after which the package-external runner called `/www/server/nginx/sbin/nginx -c <temporary-config>`. It did not persist the start exit code, PID or error log, and it did not make the subsequent `ss` listener result a blocking condition. The request then failed with curl exit 7 and HTTP `000`, proving no listener accepted the connection. No request reached the temporary edge or RC13.

The server binary is Nginx 1.28.1 with the Lua module. Its production configuration declares `lua_package_path "/www/server/nginx/lib/lua/?.lua;;"`, and `resty/core.lua` exists at that path. The prior standalone temporary config omitted this runtime search path; an observed `resty.core` load alert is consistent with the temporary worker failing during startup even though `nginx -t` had parsed the configuration. The new package renders the temporary config with the production Lua module path and references the already-existing production Basic Auth file without reading, copying or generating any credential.

The runner used `set -Euo pipefail`, which does not enable lowercase `errexit`. The Nginx start, listener check, exact gate and post-gate assertions could therefore fail without terminating the runner. It later wrote a hard-coded PASS file. The exact package's inner gate correctly wrote FAIL; the outer PASS was invalid.

The deleted temporary runtime means the historical PID, start exit code and error log cannot be recovered after the fact. This record does not invent them. The observed OpenResty `resty.core` startup alert is retained as a likely startup component, while the exact historical start exit remains `NOT_CAPTURED`.

## Repair

The repository-owned `render-candidate-transport-nginx.js` fixes the temporary endpoint at `market.zhengmu.cn`, loopback high port and `RC13@127.0.0.1:3213`, includes the production Lua search path, and uses the existing Basic Auth file only to produce the unauthenticated challenge. It never receives or generates a password.

`candidate-transport-preflight.sh` accepts no Basic Auth or application credentials and performs, in order:

1. RC13 direct health returns 200.
2. Temporary Nginx configuration test returns zero.
3. Nginx start returns zero and its PID is captured.
4. The PID is alive and `127.0.0.1:<port>` is LISTEN within a bounded 1–10 second startup barrier.
5. TLS/SNI verification succeeds.
6. One unauthenticated `/admin` request returns exactly 401.
7. The request ID is present in the temporary Nginx access log.

The listener is captured again immediately before the HTTP request. Scheme, host, port, `--resolve` and `--connect-to` are written without Authorization or Cookie data. Nginx stdout, stderr, PID, start exit, configuration-test output, listener snapshot, TLS result and copied error log are retained before a decision.

`candidate-transport-orchestrator.sh` deliberately does not depend on `set -e`. It explicitly captures the child exit code, verifies the child PASS line, rejects any internal FAIL, writes the failed subtask/code/timestamps, and exits with the child code. Fault injection covers 1, 7 and 126. No internal FAIL can generate an outer PASS.

## Safety boundary

The change is operations-only. It does not modify application code, schema, migration, RC13 image, production upstream or WeCom behavior. A successful transport preflight stops at `AWAITING_SYNTHETIC_CREDENTIAL_CONFIRMATION`; login and business gates require a new authorization.
