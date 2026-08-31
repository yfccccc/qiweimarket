# RC13 rollback package fix evidence

## Failure

The LF operations package preserved readable shell contents but lost the nested `nginx-atomic.sh` execute bit. `rollback.sh` invoked that nested file as an executable, so the wrapper stopped with `Permission denied` after verifying the sealed rollback target and before changing the upstream.

## Fix

- `rollback.sh` invokes `sh "$profile_dir/scripts/nginx-atomic.sh" rollback-verified`.
- `observe.sh` invokes `sh "$profile_dir/scripts/rollback.sh"`.
- `rollback.sh` requires both active and rollback ports to be exactly RC11 `3212`.
- If the upstream already contains exactly one `127.0.0.1:3212` server, the wrapper performs the RC11 health check and exits with `upstreamChanged=false nginxReloaded=false` without calling the nested mutation.
- A nested failure remains nonzero and occurs before the success line, so `rollback=PASS` cannot be emitted falsely.

## Automated proof

`deployment/shared-host/tests/rollback-package.test.js` creates a Windows-style CRLF source, normalizes it into an LF package, archives and extracts it, and executes the extracted rollback entry. The nested atomic fixture intentionally has mode 0644. The test proves:

1. the extracted entry contains LF only and runs;
2. the non-executable nested script is invoked through `sh`;
3. the only accepted rollback target is `RC11@127.0.0.1:3212`;
4. an already-restored upstream is byte-identical afterward and skips the nested action;
5. a nested exit 19 propagates nonzero, preserves the candidate upstream fixture, and never prints success.

The test is called by the existing RC8 shared-host gate. It uses only temporary synthetic files and stubs; it cannot access production Nginx, containers, databases, or network services.

PR #22 first remote run passed the shared-host release chain and Release Gate, along with build, typecheck, lint, Prisma validation, database tenant isolation, security scan, Fast Sales acceptance and Deep contract safety (10/10 total).

## Scope

No application source, Prisma schema/migration, RC13 image definition, Release workflow identity, Tag, or existing release object is changed. This is an operations-only wrapper, acceptance, test and documentation fix.
