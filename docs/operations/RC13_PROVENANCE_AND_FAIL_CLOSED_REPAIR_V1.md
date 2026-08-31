# RC13 provenance and fail-closed package repair

## Boundary

This repair is local and GitHub-only. It does not access a server or production, start RC13, create credentials, upload a package, change an edge configuration, switch traffic, or send a WeCom message. The quarantined package with SHA-256 `197528e9438966911e024a55da6d56f922cffe103a2a36a3fa623e244f48e602` remains `INVALID_DO_NOT_UPLOAD` and is not overwritten or reused.

## Canonical application identity

Live read-only verification established one complete identity:

- repository: `yinuocheng123-cloud/qiweimarket`
- tag and release: `v1.0.0-rc13`
- tag, release, OCI revision and release-manifest commit: `4e72ae716bb9e4f45e544545bdbb85126027bbeb`
- registry index digest: `sha256:027f4de355b0953273616ccd6c1328c4ca45b8c9c24d63dc19c08cd03d6b20dd`
- runnable platform: `linux/amd64`
- OCI user: `node`; existing numeric non-root contract: `1000:1000`
- release-manifest SHA-256: `5c5b5c4150784a2389e6f951d0c8b6fcbdd15dcd84ed8c68c8fe56c579f0a491`

The stale value `5f887a2dca2f3e9e4f1a8eb2f28f7996ebfedd0a` is rejected. No tag, release or image was modified to create agreement. The machine authority is `deployment/shared-host/release/RC13_APPLICATION_IDENTITY_AUTHORITY.properties`.

## Package contract

Production builds dynamically obtain a full `git rev-parse HEAD`, require a clean detached worktree, and require that commit to equal the fetched `origin/main`. Application identity and wrapper identity are separate fields. The package embeds `PACKAGE_PROVENANCE.properties`; the external manifest records its hash, and the provenance stores the canonical manifest hash with the provenance hash field normalized to zero to avoid a self-hash cycle.

The validator extracts the archive, reads provenance and the embedded application authority, and prints both expected and actual wrapper commit, application commit and image digest. It verifies the single archive root, file count, hashes, sizes, modes, numeric owner/group, canonical manifest hash, application identity and registry digest. It never prints a caller-supplied commit as an observed value.

The builder starts at `packageBuild=INCOMPLETE`. It writes all archive and manifest content to same-filesystem temporary paths, uses deterministic tar plus `gzip -n`, validates the archive, then atomically names the final package. ERR/EXIT handling preserves the first failure code; any failed child, validation, cleanup or rename writes `packageBuild=FAIL`, exits nonzero and removes the final package path. Only the last successful stage writes PASS.

## Fault injection

The isolated test creates its own temporary Git repository and exercises 18 failures: copy, mode normalization, tar, gzip, manifest generation, manifest validation, missing/malformed provenance, three embedded identity mismatches, dirty worktree, non-main detached commit, validator child failure, PowerShell-to-Bash propagation, cleanup, ERR/EXIT early exit and final atomic rename. Every case proves nonzero exit, no final package, no later PASS, no production access and zero high-confidence secret hits. Two clean builds must be byte-for-byte deterministic.

## Stop rule

After the operations PR is merged, rebuild twice from a new clean detached worktree at the new `origin/main`. If identity, provenance, deterministic archive hashes, manifest, modes, owners or secret scan disagree, stop at `BLOCKED_SAFE`. A passing result is only `READY_FOR_NEW_CHANGE_WINDOW`; it does not authorize production work.
