# DYNAMIC_TOPOLOGY_STATE_CONTRACT_V1

- Date: 2026-09-08.
- Status: LOCAL_PASS; latest-Head CI is pending at commit creation.
- Modules: shared topology verifier, operation callers, transition regressions.
- Baseline: PR40 Head `691852ef1e3bb4f9c4d9a4d99273565491a542ee`;
  base `c773cf7428fccd246103bb00cce76d776b251de7`.
- Objective: correct the permanent-port assumption without product changes,
  production access, a merge, release or image publication.

## Root cause and contract

The preceding profile confused immutable source identities with the mutable
upstream target. It accepted only 3212 and explicitly rejected 3213 even after
authorized cutover. The rollback entry and observer repeated that fixed-port rule;
the atomic switch had a separate count-only validator.

Keep the complete reviewed vhost and two include SHA256 identities, exact paths,
single upstream block and literal loopback target. Change only the target value to
the explicit phase expectation from the existing verified deployment context.
The initial active port remains bound to its original container/image/storage and
equals the rollback port. Candidate/initial/dark are distinct canonical ports in
1024..65535. No target or expected value is derived from the inspected file.
The new environment values are `MARKETCLAW_DEPLOYMENT_PHASE` and
`MARKETCLAW_EXPECTED_ACTIVE_PORT`; both are required at operation entry.

| Phase | Expected target |
| --- | --- |
| predeploy / candidate-started / pre-cutover | original current |
| post-cutover / acceptance / rollback | candidate |
| post-rollback | rollback |

Backup, deploy, snapshot, atomic switching, rollback and observation use the same
verifier. Real predeploy retains free-port, healthy-container, image/storage and
dark-slot checks. Candidate-running phases validate candidate health instead of
requiring its port to be free. Rollback does not require a failed candidate to be
healthy. Atomic actions validate the source and result with the same gate and
restore the previous configuration if validation or reload fails. Production
`migrate` is now a strict already-named no-op; historical inline conversion tests
remain, but no production fallback is allowed. Snapshot validates the same release
identity as backup so invalid identity cannot pass its dry-run path.

## Tests and evidence

The named regression uses the unchanged independently observed source hashes. Its
four-state sequence runs the actual common, atomic-switch and rollback entry
scripts against temporary local fixture files. Docker/listeners/health/reload are
test doubles, not production evidence. The same common gate runs at all four
states, with candidate listening while the original target is still active.
Tests check exact file contents after cutover and rollback, wrong phase/target,
missing/empty/noncanonical/out-of-range values, context collisions, self-derived
expectations, unauthorized addresses, duplicate/mixed/missing/extra sources,
rollback residue and restoration after a failed Nginx test. A second synthetic
round uses 4212/4213 to disprove any permanent 3212/3213 requirement.

Local final results: named regression PASS with 23 positive checks, 53 negative
assertions and 378 rejecting entry calls across backup/deploy/snapshot and dry/real
modes. All four state outputs are PASS: predeploy 3212, candidate-started 3212 with
3213 listening, post-cutover 3213 with the old mapping absent, post-rollback 3212
with the candidate mapping absent. The actual atomic and rollback scripts changed
only temporary fixture files. Failed Nginx validation restored the original mapping.
Stable `v1.0.0` and RC operation dry-runs all passed, including complete backup,
deploy and snapshot entry paths. The full current shared-host release gate passed,
including query, execution package, security, fixture, provenance, release identity
and migration-set regressions. Its migration count is the existing repository set
(11), not a production read or migration; production background remains 10 complete.
Typecheck, production build with the stable-tag parameter, scope guard and its
regression, changed-shell syntax and redacted Gitleaks scan all passed (zero leaks).
Initial sandbox runs were blocked by Windows directory permissions; the unchanged
tests passed under normal local permissions. No assertion or capacity check was
weakened. Linux-only kernel checks remain part of the existing Linux CI.
No RC7 test, workflow, product code, database or dependency is changed.
Existing exact allowlists are extended only by the explicitly named caller/test/
record files; negative scope probes remain. Both existing hash generators are used.

## Related Versions and originals actually read

- `STRICT_NAMED_TOPOLOGY_GATE_V1` (recent): preserve the complete reviewed route
  and include source identities; supersede its fixed target limitation only.
- `STABLE_RELEASE_TAG_COMPATIBILITY_V1` (recent): retain stable/RC classification,
  commit/digest identity and malformed release rejection.
- `ACCEPTED_SALES_WORKSPACE_CI_GATES_V1` (recent): keep product frozen, exact scope
  governance and all negative probes; do not repair historical RC7 assumptions.
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1` (relevant original): initial active means
  the round's verified rollback object; candidate availability is phase dependent.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1` (relevant original): keep fixed release
  identity and approved migration-set comparison; do not use counts as authority.

Global/repository AGENTS.md and the rebuild charter were fully read. Global
section labels 6/六, 7/七 and 8/八 overlap numerically; no conflicting execution
meaning was identified for this task. The global file is unchanged this round.

## Workspace inventory

At entry the PR branch matched the fixed Head, with no tracked changes and no
ordinary untracked files. Existing ignored resources were `.next-3216-auth/`,
`.next-3216-final/`, `.next-3216/`, `.next-auth-mode-acceptance/`,
`.next-http-acceptance-run1/`, `.next-http-acceptance-run2/`,
`.next-release-compatibility/`, `.next-topology-gate/`, `.next/`, `node_modules/`
and `tsconfig.tsbuildinfo`. They were not removed or committed. This round's
production build output is `.next-dynamic-topology/`, also ignored and retained.
Build-generated edits to `tsconfig.json` and `next-env.d.ts` were restored exactly.

## Risk, acceptance and stop condition

All checks here are local/CI infrastructure acceptance. They are not production
business acceptance. Existing RC11 facts are background evidence only; no production
connection is made. Future authorized execution must supply fresh verified context
and the explicit phase/expected-port values; missing values fail closed.
The profile still rejects even cosmetic changes to pinned sources. A new source
configuration requires separate review. Keep PR40 open and unmerged after one
ordinary follow-up commit and latest-Head CI. No tag, release or image is created.
Rollback of this unmerged change is a code review decision, not a server action.
Existing build outputs, worktrees, caches and historical files are not cleaned.
The version index is updated with this original record.
