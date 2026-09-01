# RC13 Release Manifest identity authority repair

## Boundary and result

This operations-only repair was performed locally and on GitHub. It did not access a production server, upload an execution package, start RC13, create production credentials, open a production login page, modify the production edge proxy, switch traffic, or send a WeCom message. The execution package with SHA-256 `bd817ad933640482081f6ba1be1d102c02ed26b294c684095a5ec9113fcdbebf` remains `SUPERSEDED_RELEASE_MANIFEST_AUTHORITY_MISMATCH`.

## Original failure forensics

The old application authority stored only the ambiguous field `release_manifest_sha256=5c5b5c4150784a2389e6f951d0c8b6fcbdd15dcd84ed8c68c8fe56c579f0a491`. It did not store an object kind, workflow run, artifact ID, Release Asset ID, archive path, inner path, byte length, API digest, canonicalizer version or hash domain. The blocked V4 window observed the extracted `release-build.json` raw SHA-256 `fb78599561e2045ece2e6a0f418a3477dc5a8e3e1f548d7502b469f3823d7b6c` and stopped before production access.

Fresh official forensics used three new directories and three independent downloads from Actions Artifact ID `9735933644`, workflow run `33324786607`. Every archive was 635 bytes with SHA-256 `7168445c1ae7516c8489345a6f6221d6f1085362d8a1a741265ba326128b7d18`; the GitHub API artifact digest was the same value. Every extracted `release-build.json` was 919 bytes with SHA-256 `fb78599561e2045ece2e6a0f418a3477dc5a8e3e1f548d7502b469f3823d7b6c`. The fixed GitHub Release ID `379348894` had zero Release Assets, and the repository contained exactly one Actions Artifact with the fixed metadata name.

The old `5c5b5c…` value matches neither the official archive, the inner Manifest, the canonical Manifest, common line-ending/indentation/field-order variants, nor any of 7,179 candidate files across 28 local RC13 workspaces. No original byte object or calculation record was preserved. Therefore the evidence-backed root cause is `UNTRACEABLE_AUTHORITY_HASH_DUE_TO_MISSING_SOURCE_OBJECT_IDENTITY`; the unavailable source bytes behind the old value remain `UNRESOLVED` and are not guessed. This is not classified as archive-versus-inner mismatch because the old value matches neither object.

## New identity domains

- Source object: `GITHUB_ACTIONS_ARTIFACT_ZIP`, ID `9735933644`, raw SHA-256 `716844…b7d18`.
- Inner object: `release-build.json`, raw SHA-256 `fb7859…d7b6c`.
- Canonical content: strict UTF-8 without BOM, recursive deterministic key ordering, LF, one trailing newline, SHA-256 `922e70…90edc`.
- Business payload: application commit `4e72ae716bb9e4f45e544545bdbb85126027bbeb`, immutable image digest `sha256:027f4de355b0953273616ccd6c1328c4ca45b8c9c24d63dc19c08cd03d6b20dd`, release tag `v1.0.0-rc13`, workflow run `33324786607`, platform `linux/amd64` and matching OCI revision.

`RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties` keeps these domains separate. The official ZIP bytes are embedded as canonical Base64 and independently reconstructed offline. The canonicalizer preserves unknown fields; raw-object mismatches remain blocking even when semantic or canonical content agrees. The Authority does not self-hash, so no placeholder calculation is used or mislabeled.

## External identity closure

`EXTERNAL_IDENTITY_OBJECT_LOCK.properties` seals nine identities: Git Tag, GitHub Release, verified Release Asset absence, Actions Artifact, OCI Manifest, registry digest, package provenance, Fixture Authority and Runtime Dependency Lock. The result is zero unknown, zero cross-object hash comparisons and zero unsealed identities.

## Verification

The dedicated suite injects 29 failures, including every required cross-object, byte drift, semantic drift, caller-forged PASS, unstable-download and child-exit condition. Every failure exits nonzero, produces no transition authorization or package PASS, executes no later PASS stage and records `productionAccessed=false`. Existing package fault injection adds a release-authority child failure and verifies package/SCA propagation. Successful runs verify the official archive, inner bytes, canonical bytes, application identity, package provenance, expanded runtime dependency closure and package-only clean room.

## Next-window rule

This repair is not production authorization. A future, separately authorized window must use a fresh backup, isolated restore, embedded synthetic fixture, pre-cutover hard gates, exactly one atomic cutover, minute-zero gates and a full 30-minute observation. It must not resume the V4 window, reuse its state, or represent its backup as fresh.
