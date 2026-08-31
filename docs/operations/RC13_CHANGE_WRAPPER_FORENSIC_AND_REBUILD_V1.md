# RC13 Change Wrapper Forensic and Rebuild V1

## Scope and immutable baseline

- Failed window: `20260831T215200+0800`; forensic-only, never resumable.
- Production baseline reported by the retained evidence: RC11 at `127.0.0.1:3212`; RC9 and PostgreSQL healthy; cutover count 0; rollback count 0.
- This investigation used the local retained window only. It did not connect to production, submit an application login, start RC13, change an upstream, write a database, or send a WeCom message.
- All 21 paths named by `FINAL_EVIDENCE_MANIFEST.sha256` were recalculated and matched. The manifest did not cover the window-local wrapper/source scripts and did not contain a failing command, exit code, or stderr artifact.

## Forensic classification

`original_failure_classification=ROOT_CAUSE_BOUNDED_TO_36_COMMANDS`

The last machine-evidenced successful stage is `PRE_CREDENTIAL_DATA_BASELINE`: the retained properties prove a non-synthetic `id+xmin` fingerprint and zero synthetic residue. That file contains no execution timestamp. The latest trustworthy embedded completion timestamp in the preceding evidence is the credential-free transport preflight at `2026-08-31T22:01:59+08:00`; file copy times are not treated as command execution times.

The first stage without completion evidence is `PRE_CUTOVER_SYNTHETIC_FIXTURE_STAGING`. `FIXTURE_STAGE.properties`, a cutover intent, and a cutover result are absent from the retained evidence. The final report says the outer bridge received a nonzero result, but the bridge did not retain the child exit code or diagnostic stream.

The old stage had these 36 top-level failure sites before its PASS file:

1. Assert the runtime directory is absent.
2. Create the private runtime directory.
3. Assert the fixture source exists.
4. Inspect and assert candidate state/health/restart count.
5. Read Basic Auth user.
6. Read Basic Auth password.
7. Read ADMIN email.
8. Read ADMIN password.
9. Read SALES email.
10. Read SALES password.
11. Read the additional synthetic password.
12. Validate Basic Auth user identity.
13. Validate ADMIN email identity.
14. Validate SALES email identity.
15. Validate Basic Auth password length.
16. Validate ADMIN password length.
17. Validate SALES password length.
18. Validate the additional password length.
19. Copy the formal Basic Auth file to the private backup.
20. Hash the Basic Auth backup pipeline.
21. Assert the synthetic Basic Auth user is absent.
22. Generate the temporary Basic Auth hash.
23. Copy the formal Basic Auth file to the new candidate file.
24. Append the synthetic Basic Auth entry.
25. Copy ownership to the new file.
26. Copy mode to the new file.
27. Atomically replace the formal Basic Auth file.
28. Assert formal Basic Auth owner/group/mode.
29. Assert the edge worker can read the formal Basic Auth file.
30. Copy the fixture into the candidate container.
31. Set the container fixture mode.
32. Run fixture setup.
33. Run fixture counts.
34. Assert the pre-gate BattleRecord count is zero.
35. Assert cross-tenant visibility is zero.
36. Persist `FIXTURE_STAGE.properties`.

The EXIT handler also contained five unobserved cleanup operations: fixture-data cleanup, fixture-file removal, backup copy for restoration, atomic Basic Auth restoration, and runtime removal. They can obscure cleanup quality, but they execute only after an earlier nonzero status and therefore do not expand the 36 candidates for the first failing command.

The evidence cannot narrow the root cause further. In particular, final absence of a temporary Basic Auth entry or fixture residue is also the intended result of the old EXIT cleanup and does not prove that the corresponding mutation was never attempted. The local `server-evidence` directory is demonstrably a selected collection because known successful preflight logs are also absent; absence of `FIXTURE_SETUP.json` therefore cannot prove a control-flow boundary.

## Rebuild

`fixture-stage-observable.sh` is now the only package entry for staging and cleaning a production acceptance fixture. Fourteen fixed, redacted command labels cover contract/config validation, private runtime creation, Basic Auth backup/preparation/atomic installation/access verification, candidate health, fixture copy/mode/setup/JSON validation/count verification, and the stage result. Four fixed cleanup command identifiers cover fixture data, fixture file, Basic Auth restoration, and private runtime removal.

Every command first atomically persists a STARTED JSON record and then atomically replaces it with a completed record containing:

- `started_at` and `completed_at`
- `stage_id` and `command_id`
- `script_name` and exact wrapper call-site `line_number`
- `exit_code` and `pipeline_exit_codes`
- `redacted_stderr_path` and `stderr_sha256`

The wrapper pipes only stderr through an in-process allowlisted redactor before any diagnostic file is written. Exact in-memory synthetic secrets and any line resembling Authorization, Cookie, password, token, API key, client secret, or PostgreSQL connection material are replaced. Raw commands and `BASH_COMMAND` are never recorded. ERR, EXIT, HUP, INT, and TERM handlers create a fixed-label failure record for an otherwise unhandled exit.

Attempt markers are written before the two mutations whose success could otherwise precede marker persistence: Basic Auth installation and fixture setup. Cleanup is therefore attempted even if the mutation succeeds and the following marker/write fails. All four cleanup commands run even when an earlier cleanup command fails, and each receives its own record.

The wrapper has no cutover command or cutover caller. A staging failure cannot switch or retry switching. A successful stage deliberately remains staged for later hard gates; cleanup is an explicit entry and is required after the observation/human decision in a new window.

Final-package normalization and manifest generation assign 0755 to every `.sh` path, including explicitly interpreted test fixtures, and 0644 to other regular files unless an existing Node tool is intentionally executable. This removes a Windows/MSYS versus Linux archive-header mismatch without creating execute-bit dependence: every nested shell caller still names its interpreter, and the destructive extraction regression removes execute bits before invoking the chain.

## Fault injection and dry run

The isolated test injects every one of 14 staging command identifiers and every one of four cleanup identifiers. It covers command-not-found (127), file-copy, permission, JSON/config, network (7), arbitrary child nonzero, simulated secret-bearing stderr, and cleanup failure. Every case asserts exact stage/command/line/exit, completed atomic state, redaction hash, zero sensitive-value hits, no later staging command, no cutover, and determinate cleanup state.

- Fault injection: 18 PASS, 0 FAIL.
- Successful isolated staging plus explicit cleanup: PASS.
- Sensitive-value scan: 0.
- Cutover attempted/count: false/0.

This proof is local and synthetic. It does not reuse the failed window, its backup, or its credentials, and it does not authorize a production action.

## New-window contract

A future, separately authorized window must use a new run identifier and newly generated credentials, then execute a fresh backup, isolated restore, synthetic fixture stage, pre-cutover hard gate, at most one atomic cutover, minute-zero gate, 30-minute observation, and explicit cleanup. Neither the failed window state nor its backup qualifies as fresh evidence.
