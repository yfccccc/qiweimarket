# MarketClaw V1 Dependency Security Policy

## Gate rule

`package-lock.json` is the release dependency source of truth. Production dependencies must use the exact versions declared in `package.json`, and release builds must use `npm ci`. A release candidate is blocked by any unresolved critical or high production advisory unless a separately approved, time-bounded exception documents reachability, compensating controls, owner, and expiry.

## Candidate 001 advisory record

Before the V1 dependency lock was refreshed, `npm audit --omit=dev` reported seven affected dependency instances across two upstream advisories:

| Advisory | Transitive path | Runtime-risk assessment | Candidate resolution |
| --- | --- | --- | --- |
| `GHSA-ggr8-5vv4-36mx` | `prisma -> @prisma/config -> deepmerge-ts` | The vulnerable recursive merge behavior is in Prisma configuration tooling. It is not exposed as an application request handler, but Prisma is present in the release toolchain and therefore cannot be silently waived. | Prisma is exactly locked at `6.12.0`; the resulting production audit contains no finding. |
| `GHSA-2v37-7h3g-55p8` | `next -> postcss -> nanoid` | The affected custom-generator input is not called directly by MarketClaw business code. It remains part of the web framework dependency tree, so framework-level remediation is required rather than an application workaround. | Next.js is exactly locked at `16.3.1`; the resulting production audit contains no finding. |

The previous audit described both findings as having no fix in that dependency tree. MarketClaw did not patch vendored packages, add overrides, suppress audit output, or weaken the gate. The candidate instead uses a reviewed exact-version dependency set whose current audit result is zero known vulnerabilities.

## Current mitigations

- exact production dependency versions in `package.json`;
- committed `package-lock.json` and clean installation through `npm ci`;
- multi-stage Docker build with production execution as the unprivileged `node` user;
- no runtime package installation and no server-side source build;
- Provider, authentication, enterprise isolation, and runtime-reference gates remain mandatory after dependency changes;
- dependency audit output must not contain or upload environment secrets.

## Upgrade policy

1. Run `npm audit --omit=dev` for every release candidate and dependency pull request.
2. Review framework and ORM release notes before changing Next.js, React, Prisma, or PostgreSQL compatibility.
3. Never use `npm audit fix --force` on the V1 release branch.
4. Apply upgrades in an isolated branch, preserve exact version locks, regenerate the lockfile with the approved Node/npm toolchain, and run the complete release regression.
5. Reopen this policy record if a high or critical advisory reappears; no-fix status alone does not constitute release approval.

## Candidate 001 evidence

The release-gate execution on 2026-08-21 returned `high=0`, `critical=0`, and `total=0` for production dependencies. This evidence must be regenerated from the committed candidate before release publication.
