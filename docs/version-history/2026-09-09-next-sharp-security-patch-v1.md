# NEXT_SHARP_SECURITY_PATCH_V1

- Date: 2026-09-09
- Status: LOCAL_VERIFIED_CI_PENDING; no release or production change authorized by this record alone.
- Modules: exact production dependency pins, existing lockfile, release scope contract and regression evidence.

## Objective and baseline

Preserve the accepted MarketClaw customer workflow while removing the two production dependency advisories. The owner explicitly authorized Next.js 16.3.1 to 16.3.3 and sharp 0.35.3 to 0.35.4, followed by the existing review and release process. Product source, schema, migrations, runtime configuration and toolchain remain unchanged.

PR #40 base is `c773cf7428fccd246103bb00cce76d776b251de7`; its original head is `ec578a8e9c6d1a21254806e12e01525a4e806ef1`. The separate thirteen-file recovery commit is `2e792433f6a650f552f4fd7a565fd705ef6ff754`.

The original head's package files were extracted without a project copy and audited separately. They match the dependency files before the recovery commit. Both resolve Next.js 16.3.1 and sharp 0.35.3; the baseline production audit exits 1 with Critical 1, High 1, Moderate 0 and Low 0. The recovery changes did not introduce either dependency version.

## Exact changes

- Pin the existing direct Next.js dependency to 16.3.3.
- Pin its transitive sharp dependency to 0.35.4 through an exact npm override. Retain the existing npm lockfile and strict official-registry TLS verification.
- Permit only the associated Next.js platform packages and sharp native/platform dependencies to change. npm generates all resolution and integrity metadata; no unrelated dependency or toolchain upgrade is authorized.
- Add a regression that compares the manifest and every lockfile record with the original head, rejects unrelated drift, validates official package sources, checks actual installed versions, and performs a native PNG/AVIF round trip.
- Extend the existing release scope contract with four explicit security files. Preserve protected product scope checks, negative scope probes, topology and recovery checks, source hashes and production audit severity.

## Validation and evidence

The recovery implementation has already passed its real local shell chain: a rejected dual mapping produces ROLLBACK, validates the independently pinned trusted snapshot, restores the single rollback target, validates configuration, reloads, checks health and passes the final strict topology gate. There are 13 positive and 15 negative recovery scenarios; the same regression fails on the original implementation because ROLLBACK is absent. Named topology coverage passes 23 positive, 53 negative contract and 378 negative entry cases, including all four deployment states.

Post-upgrade lockfile and installed production audits both exit 0: Critical 0, High 0, Moderate 0, Low 0. Actual installed versions are Next.js 16.3.3 and sharp 0.35.4. All 37 changed package records belong to the exact patches and their platform dependencies; no package was added or removed. Official sharp WASM metadata changes its runtime requirement to `^1.11.3`; that runtime's already locked version and package record remain unchanged. The dependency contract, its six negative mutations and real native PNG/AVIF round trip pass.

All 26 post-upgrade local checks pass: schema validation; database tenant attacks; application isolation; content supply; pilot roles; shared database; build identity; connection exhaustion; callback security; API state tenant boundaries; Fast Sales; commercial readiness; reasoning and provider contracts; offline safety; provider faults; runtime reference isolation; live runner; authentication boundary and mode; customer context; fixture isolation; fresh holdout; route type generation; typecheck; and production build with formal `v1.0.0` parameters. Scope guard and the six-file secret scan pass. Build-generated source configuration was restored byte-for-byte.

Real Edge browser acceptance of the local production build passes with required password login, two isolated synthetic enterprises and four accounts. Desktop 1440px and mobile 390px exercise manual customer selection, analysis, three reply modes, best material, actual reply/material clipboard contents, next action, customer situation save and follow-up records. Both tenant directions reject foreign state, customer and analysis requests; direct navigation, refresh and back remain isolated. Static resources return 200 and page runtime errors are zero. This local check uses the unchanged default local reasoning mode; production Provider acceptance remains mandatory later. No external message is sent. The two synthetic enterprises remain only in the round's isolated local test database.

The first official package installation ended with a network ECONNRESET. The single retry, using npm's verified cache with TLS still enabled, completed successfully. The complete post-upgrade shared deployment release gate now exits 0, including formal and RC parameters, four-state named topology, the real shell recovery chain and all existing packaging regressions. Final scope guard and the nine-file secret scan also pass. Prior-version checks do not count as post-upgrade validation.

The first full gate exposed a Windows archive mode mismatch in the new recovery helper. Removing its unused shebang preserves the required 0644 mode and explicit Node callers. The unchanged package provenance regression passes all 19 injected failure cases and its successful, deterministic and clean-room paths; the second full gate passes. This narrow recovery follow-up is ordinary commit `75d610104259cf04e95e688a9bf0ff431438cdbc`, separate from both the original thirteen-file commit and this dependency patch. No history or gate was rewritten.

`LOCAL_DOCKER_BUILD=NOT_RUN_DUE_TO_CONFIRMED_LOCAL_TLS_FAILURE`. The two previous local Docker attempts failed on official package download TLS/network transport. No further local Docker attempt or TLS bypass is permitted; Docker verification must come from the new PR head's CI.

Official references: [Next.js 16.3.3](https://github.com/vercel/next.js/releases/tag/v16.3.3), [sharp 0.35.4](https://github.com/lovell/sharp/releases/tag/v0.35.4). Historical successful audits establish their execution-time result only; newly published advisories require the current audit.

## Risks and stop conditions

Stop before merge if exact pins leave any Critical or High production finding, introduce unexplained lockfile drift or product regression, or fail the required local/CI checks. Incomplete work remains Draft. CI does not replace local or production business acceptance. No production connection, release, deployment or cleanup has occurred during this dependency edit. RC11 and its backups must remain recoverable throughout any later authorized deployment.

## Related Versions and source retrieval

The following original records were read, rather than relying on their index summaries:

- `TOPOLOGY_RECOVERY_CHAIN_V1` (2026-09-09): most recent record; preserve the separate trusted recovery entry and independent thirteen-file commit.
- `DYNAMIC_TOPOLOGY_STATE_CONTRACT_V1` (2026-09-08): recent state contract; current, candidate and rollback ports remain context-bound across the complete state machine.
- `STRICT_NAMED_TOPOLOGY_GATE_V1` (2026-09-08): recent topology contract; preserve all named references, exact source identities and rejection of mixed/legacy topology.
- `STABLE_RELEASE_TAG_COMPATIBILITY_V1` (2026-09-08): formal and RC parameter validation must both survive the security patch.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1` (2026-08-31) and `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1` (2026-08-30): retain controlled deployment context, backup provenance, fixed image identity and caller consistency.
- `RC13_HAIRPIN_OBSERVATION_GATE_V1` (2026-08-31): retain observation semantics and stop-on-failure behavior.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1` (2026-08-30): preserve the fixed container/toolchain contract and real audit requirement; do not repeat the confirmed failing local Docker transport workaround.

The repository charter, `DEPENDENCY_SECURITY_POLICY_V1` and `MARKETCLAW_V1_RELEASE_STANDARD` were also read. They require minimal exact security remediation, unchanged business boundaries and immutable reviewed releases.
