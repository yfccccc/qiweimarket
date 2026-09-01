# RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1

## Metadata

- Version ID: `RC13_RELEASE_MANIFEST_IDENTITY_AUTHORITY_REPAIR_V1`
- Date: `2026-09-01`
- Status: `READY_FOR_DRAFT_PR`
- Baseline commit: `52b362a331a792c78cb7e6539977b02ade7c3957`
- Application commit: `4e72ae716bb9e4f45e544545bdbb85126027bbeb`
- Application image: `sha256:027f4de355b0953273616ccd6c1328c4ca45b8c9c24d63dc19c08cd03d6b20dd`

## Change

Replace the ambiguous and untraceable `release_manifest_sha256` assertion with a versioned Release Manifest identity authority. The new authority separates the GitHub Actions Artifact ZIP raw identity, inner Manifest raw identity, canonical JSON identity and application/OCI payload. It embeds the official archive bytes and Manifest, closes all nine external identity objects, integrates verification into package provenance, package validation, clean room and Sealed Change Authority, and adds 29 dedicated fail-closed injections.

The runtime dependency closure retains all 359 baseline dependencies and expands to cover the new embedded tools, identities and official bytes. No dependency is unknown or unsealed.

## Related Versions

- `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`: direct predecessor for embedded Fixture Authority, Runtime Dependency Lock and package-only clean room.
- `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`: source of distinct wrapper/application identities, package provenance and child-exit propagation; its ambiguous Release Manifest SHA is corrected here.
- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`: source of observable fail-closed stages and the rule that a blocked window cannot resume.
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`: source of deterministic cross-platform archive and explicit interpreter verification.
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`: source of RC13 Tag, Release, commit and image digest triple binding.
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`: source of immutable image, OCI revision, platform and non-root contract.
- `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`: source of the rule that a child nonzero result cannot become outer PASS.

## Historical records read and impact

The three most recent relevant records were `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`, `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1` and `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`. Direct related records listed above were also read before modification. They require immutable application identity, distinct wrapper identity, no old-window continuation, complete embedded dependencies, deterministic packages, exact child exit propagation, a correction record rather than history rewriting, and no production action during this task.

## Stop rule

After an operations-only Draft PR passes all required checks and is merge-committed, rebuild twice from a fresh detached merged `origin/main`. Stop at `READY_FOR_NEW_CHANGE_WINDOW`; do not upload or open production.
