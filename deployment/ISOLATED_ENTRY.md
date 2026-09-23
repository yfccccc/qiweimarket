# Isolated delivery rehearsal

This supplements the existing dedicated `compose.yml` and `Caddyfile`; it does not replace the production release chain. PR #58 supplies the four-tab application. This branch adds local delivery orchestration and narrowly scoped employee onboarding/session fixes. Keep both PRs Draft until real acceptance and release gates pass.

## One operation after initial setup

`node scripts/deploy-isolated.js <absolute-path-to-private-manifest.json>`

Copy the adjacent JSON example outside Git and fill the reviewed commit, version and immutable artifact identity. A local `sha256:…` image ID is accepted explicitly as an image ID, **not** as a registry manifest digest. Images must already be imported/pulled by the approved artifact process. No image build, push or pull is hidden in this command.

The private environment file must contain independently generated test-only values for `POSTGRES_DB` and `POSTGRES_USER` (both start with `mc_test_`), `POSTGRES_PASSWORD` (24+ characters), `DATABASE_URL` pointing to that user/database on `postgres:5432`, `AUTH_MODE=required`, and `MARKETCLAW_SESSION_SECRET` (32+ characters). Use a fresh random secret, never the production file. Preserve the application’s existing runtime settings for provider/model/reasoning; use a synthetic API key in rehearsal. No paid provider request is part of deployment. Do not put real WeCom credentials or authorization data in this environment.

The executable validates the local Docker endpoint, exact artifact/OCI identity, available disk, loopback port, project-owned volumes/networks, database credentials and mounts. It starts only the named isolated database, dumps it, validates the archive and restores it into a separate disposable database, runs additive migrations, starts the fixed application, checks health/build identity and unauthenticated API denial. Repeating the operation reuses the database/volumes; it does not reinitialize users or tenants. Backups and restore-probe databases are retained until explicit cleanup. A failed step stops subsequent steps and reports a redacted error and backup location.

This entry is **local HTTP only**. It deliberately rejects production targets, real WeCom configuration, shared volumes and external namespaces. A successful run is `PASS_LOCAL_TECHNICAL`, with business acceptance and real WeCom acceptance still pending. It is not the requested final public HTTPS test entry or a production deployment approval.

## Recovery

Do not restore a database merely to undo an application upgrade. After examining the failure, select a verified schema-compatible previous application image/commit/version in the same manifest and run the same command. New database writes, current passwords and authentication versions remain. Schema incompatibility stops recovery until reviewed. Database recovery is a separate restore into an isolated target, never automatic source replacement or volume deletion. The restore probe is evidence of archive readability, not proof that every older application remains schema-compatible.

## Enterprise onboarding boundary

Existing `lib/wecom/authorization-service.ts` owns validated installation, encrypted credential staging, unique Suite/CorpID mapping, initial administrator and BusinessPack provisioning. Do not populate this from production exports. `lib/wecom/employee-onboarding.ts` adds first-login sales binding only after official OAuth identity **and** the official customer-contact member list verify that exact ID. Existing bindings/disabled accounts/roles remain unchanged. A user outside customer-contact scope is not automatically enabled; administrators retain the existing explicit binding flow. No display-name matching, cross-tenant copying or permission expansion.

Cancellation now increments existing member authentication versions atomically with cancellation. It revokes already issued sessions, including website sessions of those bound members. Independently permitted website credentials remain usable afterwards; a repeated cancel does not revoke later website sessions again. OAuth uses the current authentication version. Four internal features do not imply automatic chat-body access; the separate data permission remains unavailable.

## Outstanding real-entry prerequisite

The provider-side independent trusted URL/callback/native-entry configuration and reversal must be verified without overwriting formal settings. Browser transport is unavailable. No new scan, permanent-code copy, production route change or server test resource creation is permitted as a shortcut. Local simulated authorization does not count as real installation acceptance.
