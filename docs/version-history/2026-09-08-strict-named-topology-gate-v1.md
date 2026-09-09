# STRICT_NAMED_TOPOLOGY_GATE_V1

- Date: 2026-09-08.
- Status: LOCAL_PASS; latest PR Head CI required before review.
- Modules: shared deployment precondition, operation dry-runs, regression fixtures.
- Baseline: `c773cf7428fccd246103bb00cce76d776b251de7` (merged PR39).
- Objective: accept the complete approved named production topology without
  changing product behavior, production configuration, image or release objects.

## Read-only facts and root cause

The current `market.zhengmu.cn` vhost has SHA256
`4857a9898a8b8abc10eb7f6067c7b6efbae9dcf7a0c493f28c65b648f5d2ea4b`,
unchanged from the preceding release attempt. RC11 app and Caddy are healthy with
zero restarts; loopback health is OK. All reads use the existing verified host key.
No production write or authentication remediation is performed in this round.
The server's read-only `nginx -T` configuration dump independently confirms one
target vhost section, one upstream-definition section, named=22 and inlineActive=0.

There are 22 distinct route positions, all referencing the same upstream name
`marketclaw_active`. They are not 22 different upstream names. The definition is
the sole block in `/www/server/panel/vhost/nginx/marketclaw-active-upstream.inc`,
with one `server 127.0.0.1:3212;` and `keepalive 32;`.

All 22 references originate directly in the target vhost, not in an include.
The table identifies the complete route set; `=` and `^~` are part of the identity.

| Server | Locations | Purpose | Count |
| --- | --- | --- | --- |
| HTTP 80 | `= /wecom-sidebar/cnas`, `= /wecom-sidebar/cnas-sales`, `= /wecom-sidebar/advisor`, `= /wecom-sidebar/arsenal`, `= /wecom-sidebar/customer-sandbox`, `= /wecom-sidebar/action-log`, `^~ /wecom-sidebar/cnas/`, `^~ /wecom-sidebar/cnas-sales/` | Existing sidebar routes and their prefix routes | 8 |
| HTTPS 443 | The same eight sidebar locations | Existing TLS sidebar entry points | 8 |
| HTTPS 443 | `= /wechat-assistant-demo` | Existing assistant entry | 1 |
| HTTPS 443 | `^~ /_next/static/` | Static assets | 1 |
| HTTPS 443 | `= /api/wecom/events`, `= /api/wecom/command`, `^~ /api/` | Callback, command and API routes | 3 |
| HTTPS 443 | `/` | Existing default application proxy | 1 |

These are observed proxy routes, not an assertion that every historical product
page still exists. No route, redirect, authentication directive or product is changed.

The two vhost includes have no named references or nested includes. Their exact
bytes preserve the independent preprod routes (ports 3311 and 3301):

- `includes/marketclaw-preprod-cnas-63883d14.conf`:
  `dc7eaa4181b5cd41f0b066c79e9fdb2b1619a350f6cd5be264944dc099539fac`.
- `includes/marketclaw-preprod-v0140-rc3-137b924.conf`:
  `cf0a1e627a95b8c0dc153948b54fa699ab8af457a53cb88257e1eb553b2d6882`.

The old `verify_sealed_predeploy_topology` assumed the *first* inline-to-named
migration had not happened: inline=22 and named=0. `backup.sh --source verified-active`
and `deploy.sh` call it before database backup or candidate startup. Current
production has already migrated, so the assumption rejects the unchanged RC11.

## Exact rule and implementation

Only `NAMED_RC11_V1` is accepted by the production predeploy gate. This is a fixed
reviewed configuration profile, not automatic detection or a new fallback mode.
SHA256 binds the complete byte identity of the vhost and both include files. Thus
all routes, modifiers, server blocks, upstream names, literal include origins and
duplicate absence are checked together, rather than trusting a count of 22.
The source paths must be the expected vhost/sibling upstream/include layout; missing,
symlinked or changed sources fail. The upstream file must match its exact single
RC11 definition. Both caller snapshot hashes must equal the reviewed vhost identity;
a fresh hash of an unauthorized configuration does not grant authorization.

`verify_predeploy_vhost` invokes this verifier before backup/deploy/snapshot dry-run
returns. Real predeploy checks invoke the same verifier and retain all container,
port, storage, active image, rollback and capacity checks. Backup now also validates
the existing complete release identity before its dry-run or mutation boundary.
The release contract still accepts stable and RC tags and rejects malformed input.

There is no identified need to re-enable an inline *production predeploy* profile:
shared production is limited to this already migrated host. The existing inline
transformer and historical fixtures/regressions remain unchanged in behavior for
historical conversion; they are not an alternative production gate. Existing
`nginx-atomic.sh` is unchanged. No RC7 test is modified.

## Validation and scope

The new regression fixture reconstructs the existing legacy vhost with only its
already observed named transformation and redirect change, then asserts its hash
equals the independently read production hash. The two non-secret includes are
likewise checked against independent hashes. No auth file or key is read.

Positive coverage includes the production snapshot and complete backup/deploy/
snapshot dry-runs with `v1.0.0` and `v1.0.0-rc11`. Negative coverage includes missing,
extra, duplicate-position, wrong route/modifier/domain/name/source, mixed/legacy
inline, empty/unresolved values, altered/duplicate upstream, missing/altered include
and incorrect release identity. Invalid backup/deploy cases run in both dry and
real modes with all host commands replaced by rejecting test stubs. No production
services can be reached, and neither mode may reach a host action on invalid input.

The existing full shared-host gate includes this regression. Its exact file lists
are extended only for this fourteen-file repair, with an independent exact diff
check against PR39 main. Product/runtime protected paths and negative scope probes
are unchanged. Two exact scope-guard document/test exceptions are added; no wildcard.
The package execution regression now supplies a complete named fixture rather than
an absent topology file. Both hash manifests are regenerated by existing tools.

Local final validation: full current shared-host gate PASS, including all original
query, rollback, execution, fixture and provenance regressions; scope guard and
scope-guard regression PASS; typecheck PASS; production build using the v1.0.0
parameter PASS; final staged-diff Gitleaks scan reports zero findings. Generated
Next configuration changes were restored; the isolated `.next-topology-gate` build
output can be cleaned after review and was not committed.

New test counts are 10 positive checks, 23 direct negative contract assertions,
and 136 rejecting entry checks (34 cases across backup/deploy and dry/real modes).
Both valid real entries pass topology validation before hitting test-only host
barriers. No host mutation occurs. Initial fixture-copy omissions were corrected
against unchanged production hashes. A Git Bash PATH precedence issue in those
test barriers was then corrected inside the test shell, without changing capacity
checks or weakening assertions; the complete gate passed on its permitted retry.
No official image is built or published; latest-Head CI validation remains required.

## Related Versions and originals actually read

- `V1_RELEASE_PR39_SAFE_STOP` (local evidence branch, recent): established the
  production/source mismatch and safe stop; its evidence commit is not included.
- `STABLE_RELEASE_TAG_COMPATIBILITY_V1` (recent): preserve PR39 stable/RC behavior,
  identity protection and frozen product boundary.
- `ACCEPTED_SALES_WORKSPACE_CI_GATES_V1` (recent): preserve exact-scope governance
  and current gates; do not repair historical RC7 failures.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1` (relevant original): establishes why the
  inline precondition existed and why current topology must be freshly observed.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1` (relevant original read in preceding
  phase of this conversation): preserve tag/digest/revision and migration safety.

Global/repository AGENTS.md and the rebuild charter were read. No old release
framework, production helper, new parser or infrastructure was introduced.

## Limitation, acceptance and rollback boundary

Byte pinning intentionally rejects even harmless source formatting changes. A
changed production configuration requires a separately reviewed profile; this
round does not authorize that change or relaxation. The approved upstream remains
RC11/3212; this repair is not general-purpose multi-host topology management.

Completion is one ordinary repair commit, an independent unmerged PR, and all CI
green on its latest Head. Owner review precedes any future merge or deployment.
Reverting the unmerged repair affects no production state. No Tag, Release, image,
production mutation, Basic Auth change or disk cleanup is performed. Index updated.
