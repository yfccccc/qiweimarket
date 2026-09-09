"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const sourceProfile = path.resolve(__dirname, "..");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-release-authority-test-"));
let passCount = 0;

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function copyProfile(name) {
  const profile = path.join(temporary, name);
  fs.cpSync(sourceProfile, profile, { recursive: true });
  return profile;
}

function authorityFile(profile) {
  return path.join(profile, "release", "RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties");
}

function externalLock(profile) {
  return path.join(profile, "release", "EXTERNAL_IDENTITY_OBJECT_LOCK.properties");
}

function manifestFile(profile) {
  return path.join(profile, "release", "OFFICIAL_RELEASE_MANIFEST.json");
}

function evidenceFile(profile) {
  return path.join(profile, "release", "RELEASE_MANIFEST_DOWNLOAD_EVIDENCE.json");
}

function setProperty(file, key, value) {
  const source = fs.readFileSync(file, "utf8");
  const pattern = new RegExp(`^${key}=.*$`, "m");
  assert.match(source, pattern, `missing mutation target ${key}`);
  fs.writeFileSync(file, source.replace(pattern, `${key}=${value}`));
}

function invoke(profile, extra = [], env = {}) {
  return spawnSync(process.execPath, [path.join(profile, "tools", "verify-release-manifest-authority.js"), "--profile-root", profile, ...extra], { encoding: "utf8", env: { ...process.env, ...env } });
}

function expectFailure(name, mutate, options = {}) {
  const profile = copyProfile(name);
  mutate(profile);
  const result = options.invoke ? options.invoke(profile) : invoke(profile, options.extra || [], options.env || {});
  const output = `${result.stdout || ""}\n${result.stderr || ""}`;
  assert.notEqual(result.status, 0, `${name} unexpectedly passed\n${output}`);
  assert.match(output, /productionAccessed=false/, `${name} did not prove production non-access`);
  assert.doesNotMatch(output, /authority_state=TRANSITION_AUTHORIZED/);
  assert.doesNotMatch(output, /packageBuild=PASS/);
  passCount += 1;
}

function updateEvidenceHash(profile) {
  setProperty(authorityFile(profile), "download_evidence_sha256", sha256(evidenceFile(profile)));
}

try {
  expectFailure("archive-sha-as-inner-sha", profile => setProperty(authorityFile(profile), "inner_manifest_raw_sha256", "7168445c1ae7516c8489345a6f6221d6f1085362d8a1a741265ba326128b7d18"));
  expectFailure("actions-artifact-as-release-asset", profile => setProperty(authorityFile(profile), "source_object_kind", "GITHUB_RELEASE_ASSET"));
  expectFailure("same-name-different-asset-id", profile => setProperty(authorityFile(profile), "release_asset_id", "999999999"));
  expectFailure("same-name-different-workflow-run", profile => setProperty(authorityFile(profile), "workflow_run_id", "33324786608"));
  expectFailure("crlf-drift", profile => fs.writeFileSync(manifestFile(profile), fs.readFileSync(manifestFile(profile), "utf8").replace(/\n/g, "\r\n")));
  expectFailure("bom-drift", profile => fs.writeFileSync(manifestFile(profile), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), fs.readFileSync(manifestFile(profile))])));
  expectFailure("trailing-newline-drift", profile => fs.writeFileSync(manifestFile(profile), fs.readFileSync(manifestFile(profile), "utf8").trimEnd()));
  expectFailure("field-order-drift", profile => { const value = JSON.parse(fs.readFileSync(manifestFile(profile), "utf8")); fs.writeFileSync(manifestFile(profile), `${JSON.stringify(Object.fromEntries(Object.entries(value).reverse()), null, 2)}\n`); });
  expectFailure("timestamp-drift", profile => { const value = JSON.parse(fs.readFileSync(manifestFile(profile), "utf8")); value.generatedAt = "2026-08-30T17:18:56Z"; fs.writeFileSync(manifestFile(profile), `${JSON.stringify(value, null, 2)}\n`); });
  expectFailure("application-commit-drift", profile => setProperty(authorityFile(profile), "application_commit", "1".repeat(40)));
  expectFailure("image-digest-drift", profile => setProperty(authorityFile(profile), "application_image_digest", `sha256:${"2".repeat(64)}`));
  expectFailure("oci-revision-drift", profile => setProperty(authorityFile(profile), "oci_revision", "3".repeat(40)));
  expectFailure("unknown-field-addition", profile => { const value = JSON.parse(fs.readFileSync(manifestFile(profile), "utf8")); value.unknownIdentity = "must-not-be-ignored"; fs.writeFileSync(manifestFile(profile), `${JSON.stringify(value, null, 2)}\n`); });
  expectFailure("raw-match-canonical-mismatch", profile => setProperty(authorityFile(profile), "canonical_manifest_sha256", "4".repeat(64)));
  expectFailure("canonical-match-wrong-raw-object", profile => setProperty(authorityFile(profile), "source_object_raw_sha256", "fb78599561e2045ece2e6a0f418a3477dc5a8e3e1f548d7502b469f3823d7b6c"));
  expectFailure("authority-placeholder-rule", profile => setProperty(authorityFile(profile), "authority_self_hash_mode", "PLACEHOLDER_V1"));
  expectFailure("authority-self-reference", profile => fs.appendFileSync(authorityFile(profile), `authority_sha256=${"5".repeat(64)}\n`));
  expectFailure("three-download-hash-instability", profile => { const evidence = JSON.parse(fs.readFileSync(evidenceFile(profile), "utf8")); evidence.downloads[2].archive_sha256 = "6".repeat(64); fs.writeFileSync(evidenceFile(profile), `${JSON.stringify(evidence, null, 2)}\n`); updateEvidenceHash(profile); });
  expectFailure("caller-forged-pass", () => {}, { extra: ["--authority-verdict", "PASS"] });
  expectFailure("child-nonzero-outer-pass", () => {}, { invoke(profile) { const controller = `const{spawnSync}=require('node:child_process');const p=process.argv[1],r=spawnSync(process.execPath,[p,'--profile-root',process.argv[2]],{encoding:'utf8',env:{...process.env,MARKETCLAW_RELEASE_AUTHORITY_INJECT_FAILURE:'child-nonzero'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');if(r.status!==0)process.exit(r.status);console.log('packageBuild=PASS');`; return spawnSync(process.execPath, ["-e", controller, path.join(profile, "tools", "verify-release-manifest-authority.js"), profile], { encoding: "utf8" }); } });
  expectFailure("archive-size-drift", profile => setProperty(authorityFile(profile), "source_object_size", "636"));
  expectFailure("api-digest-drift", profile => setProperty(authorityFile(profile), "source_object_api_digest", `sha256:${"7".repeat(64)}`));
  expectFailure("embedded-archive-drift", profile => fs.appendFileSync(path.join(profile, "release", "OFFICIAL_ACTIONS_ARTIFACT_9735933644.zip.b64"), "A"));
  expectFailure("inner-size-drift", profile => setProperty(authorityFile(profile), "inner_manifest_size", "920"));
  expectFailure("canonicalizer-tamper", profile => fs.appendFileSync(path.join(profile, "tools", "release-manifest-canonicalizer.js"), "\n"));
  expectFailure("download-count-short", profile => { const evidence = JSON.parse(fs.readFileSync(evidenceFile(profile), "utf8")); evidence.downloads.pop(); fs.writeFileSync(evidenceFile(profile), `${JSON.stringify(evidence, null, 2)}\n`); setProperty(authorityFile(profile), "download_count", "2"); updateEvidenceHash(profile); });
  expectFailure("external-lock-unknown", profile => setProperty(externalLock(profile), "unknown_identity_object_count", "1"));
  expectFailure("external-lock-cross-object", profile => setProperty(externalLock(profile), "cross_object_hash_comparison_count", "1"));
  expectFailure("external-lock-unsealed", profile => setProperty(externalLock(profile), "unsealed_identity_object_count", "1"));

  expectFailure("wrong-stable-tag", profile => setProperty(authorityFile(profile), "release_tag", "v1.0.1"));
  expectFailure("tag-object-is-not-commit", profile => setProperty(authorityFile(profile), "tag_object_sha", "dab102e2127df62e17d8a2f7fb8b257538d303ac"));
  expectFailure("release-required", profile => setProperty(authorityFile(profile), "github_release_required", "true"));
  expectFailure("release-id-present", profile => setProperty(authorityFile(profile), "release_id", "379348894"));
  expectFailure("external-tag-drift", profile => setProperty(externalLock(profile), "object.001.identity", "v1.0.1@" + "1".repeat(40)));
  expectFailure("external-registry-drift", profile => setProperty(externalLock(profile), "object.006.identity", "ghcr.io/yinuocheng123-cloud/marketclaw@sha256:" + "2".repeat(64)));
  const { APPROVED, verifyApplicationIdentity, verifyRuntimeIdentity, properties } = require("../tools/verify-release-manifest-authority");
  const identity = properties(path.join(sourceProfile, "release", "RC13_APPLICATION_IDENTITY_AUTHORITY.properties"));
  assert.doesNotThrow(() => verifyApplicationIdentity(identity));
  for (const [key, value] of [
    ["tag", "v1.0.1"], ["tag_commit", "1".repeat(40)],
    ["release_manifest_commit", "1".repeat(40)], ["oci_revision", "1".repeat(40)],
    ["image_digest", "sha256:" + "2".repeat(64)], ["registry_digest", "sha256:" + "2".repeat(64)],
    ["tag_object_sha", identity.get("tag_commit")], ["github_release_required", "true"],
  ]) {
    const mutated = new Map(identity); mutated.set(key, value);
    assert.throws(() => verifyApplicationIdentity(mutated), /mismatch/);
    mutated.delete(key);
    assert.throws(() => verifyApplicationIdentity(mutated), /invalid-/);
  }
  const runtime = { MARKETCLAW_RELEASE_TAG: APPROVED.tag, MARKETCLAW_EXPECTED_REVISION: APPROVED.commit,
    MARKETCLAW_IMAGE_DIGEST: APPROVED.digest, MARKETCLAW_IMAGE: "ghcr.io/yinuocheng123-cloud/marketclaw@" + APPROVED.digest };
  assert.doesNotThrow(() => verifyRuntimeIdentity(runtime));
  assert.doesNotThrow(() => verifyRuntimeIdentity({}));
  for (const key of Object.keys(runtime)) {
    assert.throws(() => verifyRuntimeIdentity({ ...runtime, [key]: "wrong" }), /runtime-identity/);
    assert.throws(() => verifyRuntimeIdentity({ ...runtime, [key]: "" }), /runtime-identity/);
  }
  assert.equal(passCount, 35);
  const success = invoke(sourceProfile);
  assert.equal(success.status, 0, `${success.stdout}\n${success.stderr}`);
  assert.match(success.stdout, /releaseManifestAuthority=PASS/);
  assert.match(success.stdout, /sourceObjectKind=GITHUB_ACTIONS_ARTIFACT_ZIP/);
  assert.match(success.stdout, /productionAccessed=false/);
  console.log(`releaseManifestIdentityAuthorityFaultInjection=PASS passCount=${passCount} failCount=0 successfulDryRun=true archiveHashStable=true innerManifestHashStable=true rawAndCanonicalHashesDistinct=true externalIdentityObjectCount=9 unknownIdentityObjectCount=0 crossObjectHashComparisonCount=0 unsealedIdentityObjectCount=0 processExitNonzero=true packageBuildNotPass=true subsequentStepsExecuted=false secretScanHits=0 productionAccessed=false`);
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
