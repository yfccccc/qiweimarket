# RC13_LEGACY_POOL_CAPACITY_GOVERNANCE_V1

## Metadata

- Version ID: `RC13_LEGACY_POOL_CAPACITY_GOVERNANCE_V1`
- Date: 2026-09-02
- Status: `FIX_REQUIRED`; maintenance and production-topology soak NOT completed.
- Modules: existing pool capacity precondition, legacy configuration policy/tests.
- Baseline: main `4cada858d4a62fdf43eed026f44e569c5957266f`; Draft PR #36
  `7e7bcc57e518d611290eea3ccfad999ae018f01b` before this amendment.

## Goal and changes

The user requires worst-case demand <=22 of 27 ordinary PostgreSQL connections,
leaving at least five slots; 26/27 is explicitly unacceptable. No product,
schema, permission, callback, controller lifecycle or production-routing change.
RC11 remains unchanged. The pure legacy URL transform preserves datasource
identity and all non-pool parameters. Two legacy pools at one connection each
give 10+2+2+2+2+2+2=22 including separate migration and fixture allowances.
The existing capacity precondition therefore requires at least 13 available
ordinary connections before candidate/transient clients; 12 fails, 13 passes.
Authority V3's draft hashes and dependency lock are regenerated in the same PR.
The runbook specifies protected backup, one-app-only maintenance and recovery.

## Evidence and current conclusion

Current readonly inspection finds RC11 active on 3212, legacy applications on
internal 3210/3202, and restart policies enabled. Both legacy datasource envfiles
match their running environments. Read-only parameter transformation preserves
non-pool identity and SSL fields. The current public upstream references RC11.
Compose rendering does not reproduce the live authentication hash. Therefore
the pure Docker request transform must preserve complete live Config/HostConfig
and all non-datasource env bytes with the same image ID. Keep each stopped
original container for immediate recovery; no authentication change is allowed.
Available logs do not cover seven days; callback/scheduler dependencies cannot
be excluded. Classification is RETAIN_REQUIRED_OR_UNPROVEN, not inactive.
The extra referenced MarketClaw service uses SQLite and does not consume this
PostgreSQL budget. No unrelated endpoint is visited.

Tests added: fixed maximum-budget arithmetic, drift/multiplicity/duplicate target
rejection, parameter-only transformation and idempotence, and concurrent reads
through two one-connection clients in the existing isolated database acceptance.
Execution results are pending; source assertions do not prove production state.
Earlier 90-minute simulated topology peaked at 25 and does not pass this stricter
production-topology requirement. No new candidate or production mutation has
occurred when this record is created. Repository-external evidence directory:
`marketclaw-rc13-pool-capacity-governance-20260902/`.

## Risks and recovery

Business necessity of the old instances remains unknown, so neither is retired.
Per-pool limit 1 may increase queueing and must pass isolated regression and real
observation. Changing an existing container's environment requires app-only
recreation; restore the protected original configuration/image on any anomaly.
Never modify RC11, database capacity/schema, public routing or unrelated services.
No merge/readiness claim without fresh checks, bounded configuration inventory,
90 real minutes of successful production-topology observation and zero residue.

## Related Versions and originals actually read

Recent three originals:

- `RC13_PRISMA_CONNECTION_EXHAUSTION_REPAIR_V1`: same defect; preserve production
  singleton and candidate limit 2; old snapshot/soak cannot prove maximum demand.
- `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1`: fixed merge baseline;
  preserve fixture 013 and 10 migrations/23 fixtures, no schema expansion.
- `RC13_READONLY_QUERY_LIFECYCLE_CONTRACT_REPAIR_V1`: same authority; retain all
  six entries and their lifecycle phases, no controller rewrite or skipped SQL.

Recursively read relevant originals:

- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`: shared database and immutable rollback
  identity require accounting for every parallel consumer, never stopping RC11.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`: configuration rules must originate
  in GitHub and retain migration/recovery checks.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`: preserve fixed images and production
  runtime shape, no server-side build or source patch.
- `COMMERCIAL_READINESS_SPRINT_V1`: preserve ADMIN/SALES/tenant and no-send rules.
- `VERSION_CONTEXT_GOVERNANCE_V1`: original historical conclusions, explicit
  uncertainty and this indexed record are required, not summary-only validation.

Also read AGENTS.md, the clean-rebuild charter and RC9 shared-host runbook.
Their old protected-RC9 restriction is superseded only by this user's explicit,
reversible legacy capacity-maintenance authorization; all other boundaries stay.
