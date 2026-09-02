# RC13 legacy pool capacity governance

Status: authorized procedure, NOT evidence of completed maintenance or readiness.
Repository: `yinuocheng123-cloud/qiweimarket`; existing Draft PR #36 only.

## Scope and decision

The current window authorizes reversible capacity maintenance of exactly
`marketclaw-rc9-shared-host-app-1` and
`marketclaw-shared-host-internal-pilot-app-1`. It supersedes the older prohibition
on maintaining those two legacy applications, but does not authorize changing
RC11, the database service/schema/capacity, public routing, or any unrelated site.
No application source is edited or built on the server. No production cutover.

Read-only discovery found no active public-upstream reference to either legacy
port. However, the available access logs do not cover the last seven days, and
external callback/scheduler dependencies cannot be ruled out. Neither instance
is classified INACTIVE_RECOVERABLE. Retain both; business necessity is UNKNOWN,
not proven absent. Their existing single Next process can create two independent
Prisma pools. Both have an automatic restart policy. Default pool size is 5 per
pool on the observed CPU topology; CPU quotas alone do not enforce pool limits.

## Configuration maximum, not a connection snapshot

| Consumer | Maximum client connections |
| --- | ---: |
| Unchanged RC11, two default pools | 10 |
| RC9, two pools explicitly limited to 1 each | 2 |
| internal-pilot, two pools explicitly limited to 1 each | 2 |
| Fixed PR #36 candidate, one process-global pool | 2 |
| One migration process | 2 |
| One fixture process | 2 |
| All health, diagnostic and auxiliary clients combined | 2 |
| Total | 22 |

PostgreSQL capacity remains 30 with 3 reserved connections: 27 ordinary slots,
5 unused ordinary slots. The two transient classes are accounted separately,
even when operations serialize them. No additional worker, shell client, or
unaccounted pool may consume that reserve. Inventory/process multiplicity and
other PostgreSQL consumers must be checked again before candidate startup.
The referenced MarketClaw preproduction listener uses SQLite, not this database;
it is not maintained by this procedure. Global aggregate statistics must still
detect unknown PostgreSQL consumers. A snapshot is not proof of these maxima.

`deployment/shared-host/tools/legacy-pool-capacity.js` is a pure parameter
transform/budget function, not a remote controller. It accepts only the two
legacy names, one process per running instance, limit 1 and timeout 10. Stopped
instances require separately verified inactive/recoverable classification.
The existing capacity precondition reserves candidate 2 + migration 2 + fixture
2 + auxiliaries 2 + safety 5 = 13 currently available ordinary connections.
Passing that precondition does not replace configuration inventory or the soak.
Readonly Authority V3 remains the same unmerged revision, with regenerated
hashes; all six SQL entries, phases, stdin execution and error handling remain.

## One-instance maintenance and recovery

Only the already verified MarketClaw SSH destination and pinned host key may be
used. First push these nonsecret rules and tests to GitHub and require the new
head's existing checks to pass. Do not add a new deployment controller or PR.

1. Recheck target image, state, single server process, network aliases, mounts,
   restart policy, health and envfile/runtime datasource equality. Compare RC11
   container IDs/start timestamps/restarts, database health, target vhost and
   active-upstream hashes. Do not inspect business records or unrelated sites.
2. Before any change, save complete Docker inspect, image identity, envfile,
   Compose configuration/start parameters and restoration instructions in a
   unique root-only production backup directory (0700; files 0600). Raw inspect
   and env contain secrets and MUST remain there, never stdout, logs, repository,
   local evidence or an uploaded package. Export only allowlisted metadata,
   SHA-256 values and redacted pool differences. Preserve images and all volumes.
3. RC9's verified envfile is `/opt/marketclaw-rc9-runtime/.env` and its Compose
   file is `/opt/marketclaw-rc9-profile-7fc0951/deployment/shared-host/compose.yml`.
   Pilot's verified files are `/opt/marketclaw-shared-host/profile/.env` and
   `/opt/marketclaw-shared-host/profile/docker-compose.production.yml`.
   Abort on drift rather than guessing alternate files or sources.
4. Transform only the DATABASE_URL query parameters to `connection_limit=1` and
   `pool_timeout=10`, using the fixed GitHub implementation. Assert unchanged
   username/password/host/port/database/protocol, every non-pool query parameter
   including SSL, all other env lines, owner and permissions. Keep the before
   hash and after hash; never print the URL or a raw env diff.
5. Existing container environments are immutable. Read-only comparison found
   the Compose render differs from the live authentication hash. Do not repair
   that drift or use a reconstruction that changes any non-pool environment.
   Use pure `preservedContainerRequest` on the complete live inspect: same image
   ID, Config/HostConfig, non-datasource environment, networks and aliases; only
   DATABASE_URL pool parameters change. Reject explicit endpoint addresses or
   links. Save the exact request root-only. Stop and rename just the selected
   original app to a unique recovery name, keeping its configuration. Create
   its replacement under the original name using that exact Docker Engine
   request, then start it. No image pull/build or project-wide operation. Do not
   remove images, volumes, original containers, configuration files or backups.
6. Immediately verify the maintained app health, image, effective parameters,
   process count, mounts/networks/aliases and unchanged non-pool environment.
   Compare RC11 IDs/start timestamps/restarts/health and protected edge hashes;
   check database health and passive shared-host service status. Do not probe
   unrelated URLs. If any assertion fails, stop and retain the replacement under
   a distinct failed-attempt name, restore the protected original envfile, rename
   the retained original container back, start it and verify the original state.
   Preserve the primary failure even if recovery also fails. Stop on failure.
7. Only after the first app passes may the second be maintained. Only after both
   are verified may the 22-connection budget be marked closed. Store exact
   recovery commands with the protected backup, including original envfile,
   original container ID/recovery name, image digest and app-only operation.
   Retained stopped originals are recovery assets, not synthetic-test residue.
   The pure request function performs no filesystem, SSH or Docker operations;
   the maintenance actions remain individually audited commands, not a new
   deployment controller. Do not add an authentication override or rotate keys.

## Isolated candidate and acceptance

Use a GitHub-built fixed-head image on an unused loopback-only port, never public
routing. RC11 remains the production and rollback target. Generate only this
window's synthetic ADMIN/SALES credentials and submit them only to the isolated
candidate. No real customer writes or external messages. Verify ADMIN, SALES
denial, same-tenant 200, cross-tenant 404 and customer-sandbox browser/API paths.

Run at least 90 real minutes; collect each minute total/per-instance connections,
active/idle/idle-in-transaction, peak, HTTP failures, P2037/too-many-clients and
container restarts. Require peak <=22, reserve >=5, all errors/restarts/idle
transactions zero and RC11 healthy throughout. Detect sustained growth and
verify an explainable final baseline. Prior simulated-topology evidence with a
25-connection peak is historical only and cannot satisfy this acceptance.

Always revoke temporary credentials, remove synthetic records and temporary
files, and stop the candidate after observation. Verify syntheticRemaining=0,
external_message_count=0 and unchanged RC11. Retain protected recovery backups.
An incomplete or failed 90-minute observation is not PASS or READY.

Only then update #36 evidence, review the exact diff/checks, mark Ready and merge.
Build a fresh immutable candidate from the actual merge SHA and seal the next
sequential predeploy package; do not deploy it or open a production change window.
