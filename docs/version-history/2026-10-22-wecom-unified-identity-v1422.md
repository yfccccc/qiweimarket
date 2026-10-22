# WECOM_UNIFIED_IDENTITY_V1422

- Date/author: 2026-10-22 Asia/Shanghai, Codex under explicit owner implementation and patch-release authorization.
- Baseline: production v1.4.21 / `82598a04b20add3eccda1e642342a73661d9ba5f`; independent branch `codex/wecom-unified-identity-v1422`.
- UNIQUE_GOAL: align WeCom onboarding, unified identity validation and tenant-scoped revocation, then verify the real WeCom entry.
- Status: local targeted checks pass; new CI, Release Gate, deployment and real owner entry pending.
- Exclusions: ff53afe expression candidate, AI/retrieval, CRM/DataZone, knowledge, tenant configuration, migrations and unrelated services.

## Evidence and CHANGE_SCOPE

October 20 19:08:38 CST sanitized production logs show official identity, enterprise and existing member resolution, successful session issuance/return/signature verification, then business identity rejection. The enterprise reauthorized in that window has two members without UnifiedUser associations. Other existing members have different User and UnifiedUser authVersions. These are confirmed defects; old logs cannot uniquely associate the Tencent screenshot with a particular employee. That boundary remains, without blocking repair.

- A small `lib/wecom/member-identity.ts` helper locks the exact enterprise member inside the caller's authorized transaction and creates its missing unified identity once. Existing credential hashes are preserved; OAuth-only new identities receive a random undisclosed hashed credential. Email collisions reject rather than merging a foreign identity. Disabled/forced-change/role/enterprise state is never lifted.
- Employee and installation-admin onboarding reuse the helper. OAuth invokes it after locking/rechecking authorization, covering already-bound orphan members through normal login rather than manual backfill.
- Existing signed sessions gain optional WeCom suite/corporation/enterprise/member-version scope and a hashed request correlation. Unified identity authVersion remains the credential version. No new cookie, key or authentication engine.
- Business validation checks unified identity plus exact binding, active authorization, enterprise and member revocation version. Existing cancellation increments only bound membership versions, preserving other enterprises and ordinary website access. Account API applies the same WeCom validation.
- Supporting changes: focused tests, metadata-only evidence, this record/index and existing CI/release bindings. No incidental refactoring, dependencies or deployment redesign.

DATABASE_CHANGE: no schema/migration. Normal authorized login may add UnifiedUser and associate its existing authorized User; no bulk repair, business-row rewrite or cross-tenant merge. Failed provisioning rolls back transactionally.

## Finite verification

- PostgreSQL 17 isolated loopback database: 11 groups PASS covering installer/new-sales first entry, concurrency, orphan repair/repeat, differing versions, disabled/forced-change/role/tenant/scope denial, email collision/cross-tenant rejection, cancellation including account API, other enterprise sharing identity preserved, website access preserved, repeated cancellation, reauthorization/old-token rejection, logout/reentry, cancellation before issuance, and safe correlated logs.
- Existing entry/identity/reauthorization: 26 tests PASS; signed WeCom scope: 3 tests PASS; existing third-party protocol and account/password management PASS.
- Provider responses are synthetic doubles. Real phone/WeCom entry remains pending and is not inferred from HTTP status or these checks. After deployment, one authorized non-platform member must enter the correct enterprise and reenter; owner manual acceptance is allowed.
- Invalid-role fixture was rejected by the actual database constraint; test now asserts rejection. No constraint removed.
- Full local typecheck cannot pass with the reused incomplete dependency tree (existing office parser packages missing; Prisma client older than current conversation schema). Complete new-candidate CI is mandatory; unrelated code/dependencies are not changed.
- Optional historical v1.3.2 test stops on previously removed login copy `管理员临时重置凭据`; leave that unrelated assertion unchanged. Current executable identity/password checks pass; historical suite is not reported as passing.

## Release and rollback

First exact candidate `f6069e580202bd9b61051f72576b562d41b35451`, PR #83: CI full typecheck/build/security scan/database tenant isolation pass. Release Gate also passes the new PostgreSQL identity scenarios, then both gates stop on the dependency-contract selector: v1.4.22 fell through to an old security-upgrade lock hash. Package files are byte-identical to production. Add only an exact v1.4.22 production-baseline equality branch; retain all negative mutations and registry/native checks. Runtime stays frozen at `c9fe87af14b55220fc6d8780c4b935bb21fc5d21`; the successor gate-only commit needs fresh gates. No merge/image/deployment occurred on this failure.

Use new immutable v1.4.22 and existing formal-slot workflow after exact-candidate CI/Release Gate. Retain v1.4.21 artifact/configuration and verified backup. Stop or roll back on login, isolation, revocation or real-entry failure. Do not touch other projects.

Legacy WeCom cookies lack provider scope and cannot be distinguished from website cookies. Their eight-hour lifetime must have elapsed before deployment: verify the last legacy issuance from retained production callback logs. Do not claim new scoped revocation can identify those old cookies or invalidate other tenants' website sessions as a workaround.

DEVIATION_VALUE=0; DEVIATION_STATUS=NONE; GOAL_PROGRESS=local minimum patch/targeted verification; PROGRESS_DELTA=identity defects repaired with scoped revocation coverage; 已完成=local patch and finite regression; BLOCKER=new release gates and real WeCom entry pending; NEXT_SINGLE_ACTION=freeze candidate and submit existing CI/Release Gate.

## Related Versions / originals read before editing

- Latest three: `2026-10-17-natural-reply-expression.md` (retained on its original branch, excluded), `2026-10-16-reply-fact-fidelity.md`, `2026-10-16-knowledge-relevance-ranking.md`: preserve production AI behavior and accepted limitations.
- `2026-09-29-unified-account-v132.md`: canonical identity/version/forced-change contract must also apply to WeCom.
- `2026-10-10-wecom-entry-recovery-v149.md`: retain OAuth recovery, loop guard and four entry targets; historical entry checks are not new-member acceptance.
- `2026-10-10-account-password-management-v1.md`: preserve password/website-account protections; no UI/dependency changes.
- `2026-10-16-v1421-release.md`: existing fixed-artifact backup/recovery/release workflow, without infrastructure redesign.
