# CONTENT_SUPPLY_TO_MARKETCLAW_NONPROD_INTEGRATION_V1

## Metadata

- Date: 2026-09-03
- Status: IN_VERIFICATION; no production or real-material acceptance claim.
- Baseline: remote main `56e197af2fcd0c4c3d3646ace4fe1d4d869c2378`.
- Branch: `codex/content-supply-arsenal-nonprod-v1`.
- Source baseline: neirong `83332662f16f0844796c3e22465a16ecef3ab94b`.
- Frozen RC13 candidate tag and all historical tags remain unchanged.

## Goal, implementation and boundary

Receive approved standard assets over real localhost HTTP into existing Arsenal drafts;
existing scenario ranking, explicit administrator review and human clipboard confirmation;
withdrawal, expiry and new versions stop earlier use. No parallel CMS, chat ingestion,
session archive, automatic message, customer import or business execution system.
Only clearly labelled QA synthetic material is used. Yuanpei's real document remains
excluded because its authorization is DIGITAL_STORE-only.

The exact machine contract, configuration, lifecycle and recovery instructions are in
`docs/CONTENT_SUPPLY_ARSENAL_V1.md`. One additive migration extends Arsenal and creates
transport nonce/receipt/audit records; it does not change historical migrations.
Database constraints and triggers protect immutable facts/source/approval/history.
Prisma singleton and fixed pool budget are unchanged. Existing legacy assets remain
compatible. Imported assets are excluded from immutable Arena snapshots because their
authorization must remain revocable, and generic action logs cannot record them as sent.

Browser verification found Next's internal listening-host normalization caused a valid
browser-origin rejection. The route now validates actual Host against Origin, ignores
forwarded-host, and has permanent missing/cross-site/wrong-port/protocol regressions.
Strict payload validation, HMAC/constant-time signature/time window/persisted nonces,
per-tenant keys, trusted mapping, draft-only intake and operation-bound copy audit are
tested against real PostgreSQL schemas, not mocked core services.

The unchanged historical deep-browser test exposed pre-hydration customer selection
and communication input loss. Those existing controls are disabled until React is
ready. The original deep test then passed; the cross-repository regression also holds
real JavaScript requests to assert the initial disabled state before releasing them.
No test assertion was removed or weakened. Imported cards use neutral source labels,
not generic heuristic labels that could imply delivery guarantees from a process fact.

Fixed-head review additionally found generic send history could silently drop an
inactive imported ID and still return success for a manual record. All imported IDs,
including draft/superseded/withdrawn, now fail with an audit entry before analysis.
Recommendation cards link to the live authorized copy flow instead of offering the
generic send-history selector. Permanent database and real HTTP regressions cover this.

## Verification and evidence

Permanent receiver suite: `scripts/content-supply-regression.test.js`.
Permanent cross-repository suite: source `scripts/cross-marketclaw-e2e.ts`.
Task evidence: `content-supply-marketclaw-integration-evidence/` beside both isolated
clones, with commands.jsonl containing real exits and per-command logs. Each clean
remote clone and fixed PR head needs a separate run before merge; local development
results are not substitutes. QA screenshots are evidence only for this local flow.
No removed assertions, test skips or expected failures are used to claim success.
The RC8 scope guard adds only an exact list of newly authorized integration files;
its frozen-file equality checks and negative cases remain intact.

Windows deployment-fixture shell tests are exercised locally where possible. A wall
timeout remains a failed run even if a child later prints PASS; rerun is required.
Kernel mount/noexec and real production-topology soak are not application integration
evidence, and this task does not authorize the maintenance needed to execute them.
Those pre-existing RC13 production acceptance obligations remain separate and unchanged.

## Related Versions (originals read, not inferred from this index)

1. `RC13_LEGACY_POOL_CAPACITY_GOVERNANCE_V1` — preserve the maximum connection budget;
   do not reinterpret unfinished production observation as this task's completion.
2. `RC13_PRISMA_CONNECTION_EXHAUSTION_REPAIR_V1` — reuse the production singleton and
   pool limits; fresh schema tests use bounded isolated clients and disconnect them.
3. `RC13_BUSINESSPACK_FIXTURE_SHAPE_SURGICAL_REPAIR_V1` — preserve BusinessPack shape,
   old migrations, existing fixture behavior and candidate/tag identity.
4. `COMMERCIAL_READINESS_SPRINT_V1` — reuse existing role/session and customer/Arsenal
   flow, empty/error/manual-send boundaries, and full historical application regression.
5. `VERSION_CONTEXT_GOVERNANCE_V1` — current baseline and related originals were read;
   this record and index are part of the implementation, not a replacement for history.
6. Source `DIGITAL_STORE_REAL_INTEGRATION_V1` and `V1_PHASE1_VERSION_RECORD` — retain
   source fact/approval/version gates and its stable Outbox lease/fencing/timeout mechanism.

## Rollback / unfinished / unique next action

Disable intake and roll back application commit if validation fails. Preserve additive
data and audit history; never drop data, bypass triggers or move frozen tags. No server
deployment or new release version. PRs require fixed-head clean-clone verification;
receiver merges before source. After code acceptance, the sole business next action is
explicit MarketClaw real-material authorization. `production_touched=false`.
