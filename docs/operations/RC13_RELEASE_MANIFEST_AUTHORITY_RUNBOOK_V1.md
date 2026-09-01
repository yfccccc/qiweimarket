# RC13 Release Manifest Authority runbook

## Offline package admission

1. Verify `RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties` and `EXTERNAL_IDENTITY_OBJECT_LOCK.properties` are present in the package.
2. Run `node deployment/shared-host/tools/verify-release-manifest-authority.js --profile-root deployment/shared-host`. The verifier reconstructs the fixed official Actions Artifact ZIP, verifies its object ID metadata, API/raw digest, exact member set, inner raw SHA, canonical SHA and business payload.
3. If a fresh official archive has been downloaded for the new window, add `--archive <fresh-actions-artifact-zip>`; the caller cannot override the object kind, workflow run, artifact ID, expected SHA or verdict.
4. Run the package archive verifier and package-only clean room. Any nonzero child result is final and must not be wrapped as PASS.
5. Require `unknown_identity_object_count=0`, `cross_object_hash_comparison_count=0`, `unsealed_identity_object_count=0`, runtime dependency closure PASS and secret scan hits zero.

Never compare the Actions Artifact ZIP SHA with `release-build.json`, a Release Asset, the embedded Manifest copy, canonical JSON, package Manifest or an Authority placeholder domain. File names alone are not identities.

## Production boundary

This runbook does not authorize production access. In a new approved change window, repeat fresh backup, isolated restore, synthetic fixture, pre-cutover hard gate, one atomic cutover, minute-zero gate and 30-minute observation. Do not reuse any prior window directory, state, credentials or backup freshness claim.
