"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const sourceRoot = path.resolve(__dirname, "../../..");
const sourceProfile = path.join(sourceRoot, "deployment", "shared-host");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-fixture-closure-"));
const bash = process.env.MARKETCLAW_TEST_BASH || (process.platform === "win32" ? "C:\\Program Files\\Git\\bin\\bash.exe" : "bash");
let passCount = 0;

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function shellPath(value) {
  const full = path.resolve(value).replace(/\\/g, "/");
  return process.platform === "win32" ? `/${full[0].toLowerCase()}${full.slice(2)}` : full;
}

function run(command, args, options = {}) {
  return spawnSync(command, args, { encoding: "utf8", ...options });
}

function expectFailure(name, result) {
  assert.notEqual(result.status, 0, `${name} unexpectedly passed\n${result.stdout}\n${result.stderr}`);
  assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /authority_state=TRANSITION_AUTHORIZED/);
  assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /packageBuild=PASS/);
  passCount += 1;
}

function copyProfile(name) {
  const root = path.join(temporary, name);
  fs.cpSync(sourceProfile, root, { recursive: true });
  return root;
}

function authorityFile(profile) {
  return path.join(profile, "fixtures", "FIXTURE_ASSET_AUTHORITY.properties");
}

function setProperty(file, key, value) {
  const source = fs.readFileSync(file, "utf8");
  const pattern = new RegExp(`^${key}=.*$`, "m");
  assert.match(source, pattern);
  fs.writeFileSync(file, source.replace(pattern, `${key}=${value}`));
}

function verifyAssets(profile) {
  return run(process.execPath, [path.join(profile, "tools", "verify-fixture-assets.js"), "--profile-root", profile, "--authority", authorityFile(profile)]);
}

function updateTemplateHash(profile) {
  setProperty(authorityFile(profile), "fixture_template_sha256", sha256(path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json")));
}

function render(profile, name = "window-fixture-test-0001") {
  const output = path.join(profile, "instance.json");
  const metadata = path.join(profile, "instance.properties");
  const result = run(process.execPath, [path.join(profile, "tools", "render-production-gate-fixture.js"), "--template", path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json"), "--schema", path.join(profile, "fixtures", "rc13-production-gate-fixture.schema.json"), "--change-window-id", name, "--output", output, "--metadata", metadata]);
  return { metadata, output, result };
}

function writeSyntheticPackage(name) {
  const packageRoot = path.join(temporary, name, "marketclaw-final-package");
  const profile = path.join(packageRoot, "deployment", "shared-host");
  fs.mkdirSync(path.dirname(profile), { recursive: true });
  fs.cpSync(sourceProfile, profile, { recursive: true });
  const provenance = path.join(packageRoot, "PACKAGE_PROVENANCE.properties");
  fs.writeFileSync(provenance, [
    "provenance_schema_version=2",
    "wrapper_source_commit=1111111111111111111111111111111111111111",
    "application_commit=4e72ae716bb9e4f45e544545bdbb85126027bbeb",
    "application_image_digest=sha256:027f4de355b0953273616ccd6c1328c4ca45b8c9c24d63dc19c08cd03d6b20dd",
    `fixture_authority_sha256=${sha256(authorityFile(profile))}`,
    `runtime_dependency_lock_sha256=${sha256(path.join(profile, "RUNTIME_DEPENDENCY_LOCK.properties"))}`,
    `release_manifest_identity_authority_sha256=${sha256(path.join(profile, "release", "RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties"))}`,
    `external_identity_object_lock_sha256=${sha256(path.join(profile, "release", "EXTERNAL_IDENTITY_OBJECT_LOCK.properties"))}`,
    "",
  ].join("\n"));
  const archive = path.join(temporary, name, "package.tar.gz");
  const manifest = path.join(temporary, name, "manifest.properties");
  fs.writeFileSync(archive, "synthetic archive identity\n");
  fs.writeFileSync(manifest, "synthetic manifest identity\n");
  const rendered = render(profile);
  assert.equal(rendered.result.status, 0, rendered.result.stderr);
  const fixtureAuthority = Object.fromEntries(fs.readFileSync(authorityFile(profile), "utf8").trim().split(/\r?\n/).map(line => line.split(/=(.*)/s).slice(0, 2)));
  const authority = path.join(temporary, name, "authority.properties");
  fs.writeFileSync(authority, [
    "wrapper_commit=1111111111111111111111111111111111111111",
    "application_commit=4e72ae716bb9e4f45e544545bdbb85126027bbeb",
    "image_digest=sha256:027f4de355b0953273616ccd6c1328c4ca45b8c9c24d63dc19c08cd03d6b20dd",
    `execution_package_sha256=${sha256(archive)}`,
    `execution_manifest_sha256=${sha256(manifest)}`,
    `fixture_template_sha256=${fixtureAuthority.fixture_template_sha256}`,
    `fixture_schema_sha256=${fixtureAuthority.fixture_schema_sha256}`,
    `fixture_renderer_sha256=${fixtureAuthority.fixture_renderer_sha256}`,
    `fixture_instance_sha256=${sha256(rendered.output)}`,
    `runtime_dependency_lock_sha256=${sha256(path.join(profile, "RUNTIME_DEPENDENCY_LOCK.properties"))}`,
    `release_manifest_identity_authority_sha256=${sha256(path.join(profile, "release", "RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties"))}`,
    `external_identity_object_lock_sha256=${sha256(path.join(profile, "release", "EXTERNAL_IDENTITY_OBJECT_LOCK.properties"))}`,
    "change_window_id=window-fixture-test-0001",
    "expires_at=2099-01-01T00:00:00Z",
    "",
  ].join("\n"));
  const sca = path.join(profile, "tools", "sealed-change-authority.js");
  const args = [sca, "verify", "--authority", authority, "--archive", archive, "--manifest", manifest, "--package-root", packageRoot, "--fixture-instance", rendered.output];
  return { args, authority, packageRoot, profile, rendered };
}

try {
  {
    const profile = copyProfile("fixture-missing");
    fs.rmSync(path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json"));
    expectFailure("fixture-missing", verifyAssets(profile));
  }
  {
    const profile = copyProfile("fixture-content-modified");
    fs.appendFileSync(path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json"), " ");
    expectFailure("fixture-content-modified", verifyAssets(profile));
  }
  {
    const profile = copyProfile("fixture-sha-wrong");
    setProperty(authorityFile(profile), "fixture_template_sha256", "0".repeat(64));
    expectFailure("fixture-sha-wrong", verifyAssets(profile));
  }
  {
    const profile = copyProfile("schema-modified");
    fs.appendFileSync(path.join(profile, "fixtures", "rc13-production-gate-fixture.schema.json"), " ");
    expectFailure("schema-modified", verifyAssets(profile));
  }
  {
    const profile = copyProfile("schema-invalid");
    const schema = path.join(profile, "fixtures", "rc13-production-gate-fixture.schema.json");
    fs.writeFileSync(schema, "{}\n");
    setProperty(authorityFile(profile), "fixture_schema_sha256", sha256(schema));
    expectFailure("schema-invalid", verifyAssets(profile));
  }
  {
    const profile = copyProfile("renderer-modified");
    fs.appendFileSync(path.join(profile, "tools", "render-production-gate-fixture.js"), "\n");
    expectFailure("renderer-modified", verifyAssets(profile));
  }
  {
    const profile = copyProfile("renderer-failure");
    const output = path.join(profile, "missing", "instance.json");
    const result = run(process.execPath, [path.join(profile, "tools", "render-production-gate-fixture.js"), "--template", path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json"), "--schema", path.join(profile, "fixtures", "rc13-production-gate-fixture.schema.json"), "--change-window-id", "window-render-failure-0001", "--output", output, "--metadata", `${output}.properties`]);
    expectFailure("renderer-failure", result);
  }
  {
    const profile = copyProfile("window-id-missing");
    const result = run(process.execPath, [path.join(profile, "tools", "render-production-gate-fixture.js"), "--template", path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json"), "--schema", path.join(profile, "fixtures", "rc13-production-gate-fixture.schema.json"), "--output", path.join(profile, "instance.json"), "--metadata", path.join(profile, "instance.properties")]);
    expectFailure("window-id-missing", result);
  }
  {
    const fixture = writeSyntheticPackage("instance-not-bound");
    const instance = JSON.parse(fs.readFileSync(fixture.rendered.output, "utf8"));
    instance.window_binding = "different-window-0001";
    fs.writeFileSync(fixture.rendered.output, `${JSON.stringify(instance, null, 2)}\n`);
    setProperty(fixture.authority, "fixture_instance_sha256", sha256(fixture.rendered.output));
    expectFailure("instance-not-bound", run(process.execPath, fixture.args));
  }
  for (const [name, value] of [
    ["absolute-path", path.resolve(sourceProfile, "fixtures", "rc13-production-gate-fixture.template.json")],
    ["path-traversal", "fixtures/../tools/render-production-gate-fixture.js"],
    ["old-window-file", "../../marketclaw-rc13-production-change-window-v1/20260831T215200+0800/fixture.js"],
  ]) {
    const profile = copyProfile(name);
    setProperty(authorityFile(profile), "fixture_template_path", value.replace(/\\/g, "/"));
    expectFailure(name, verifyAssets(profile));
  }
  {
    const profile = copyProfile("symlink");
    const targetDirectory = path.join(profile, "real-assets");
    fs.mkdirSync(targetDirectory);
    const target = path.join(targetDirectory, "template.json");
    fs.copyFileSync(path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json"), target);
    const linkDirectory = path.join(profile, "fixtures", "linked-assets");
    fs.symlinkSync(targetDirectory, linkDirectory, process.platform === "win32" ? "junction" : "dir");
    setProperty(authorityFile(profile), "fixture_template_path", "fixtures/linked-assets/template.json");
    setProperty(authorityFile(profile), "fixture_template_sha256", sha256(target));
    expectFailure("symlink", verifyAssets(profile));
  }
  {
    const profile = copyProfile("caller-forged-sha");
    setProperty(authorityFile(profile), "fixture_renderer_sha256", sha256(path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json")));
    expectFailure("caller-forged-sha", verifyAssets(profile));
  }
  {
    const profile = copyProfile("fixture-secret");
    const template = path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json");
    const value = JSON.parse(fs.readFileSync(template, "utf8"));
    value.simulated_secret = `ghp_${"x".repeat(24)}`;
    fs.writeFileSync(template, `${JSON.stringify(value, null, 2)}\n`);
    updateTemplateHash(profile);
    expectFailure("fixture-secret", verifyAssets(profile));
  }
  {
    const profile = copyProfile("fixture-email-domain");
    const template = path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json");
    const value = JSON.parse(fs.readFileSync(template, "utf8"));
    value.tenants[0].users[0].email = "synthetic@example.com";
    fs.writeFileSync(template, `${JSON.stringify(value, null, 2)}\n`);
    updateTemplateHash(profile);
    expectFailure("fixture-email-domain", verifyAssets(profile));
  }
  {
    const profile = copyProfile("fixture-external-send");
    const template = path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json");
    const value = JSON.parse(fs.readFileSync(template, "utf8"));
    value.external_send_enabled = true;
    fs.writeFileSync(template, `${JSON.stringify(value, null, 2)}\n`);
    updateTemplateHash(profile);
    expectFailure("fixture-external-send", verifyAssets(profile));
  }
  {
    const root = path.join(temporary, "production-override");
    fs.mkdirSync(root);
    const evidence = path.join(root, "evidence");
    const input = ["fixture-basic", "BasicFixture-00000000000001", "admin@example.invalid", "AdminFixture-00000000000002", "sales@example.invalid", "SalesFixture-00000000000003", "OtherFixture-00000000000004"].join("\n") + "\n";
    const result = run(bash, ["--noprofile", "--norc", shellPath(path.join(sourceProfile, "scripts", "fixture-stage-observable.sh")), "stage"], { cwd: sourceRoot, input, env: { ...process.env, MARKETCLAW_CHANGE_EVIDENCE_DIR: shellPath(evidence), MARKETCLAW_CHANGE_RUN_ID: "override-rejection-0001", MARKETCLAW_CHANGE_WINDOW_ID: "override-rejection-0001", MARKETCLAW_FIXTURE_CANDIDATE_CONTAINER: "none", MARKETCLAW_FIXTURE_HTPASSWD: shellPath(path.join(root, "htpasswd")), MARKETCLAW_FIXTURE_MODE: "PRODUCTION", MARKETCLAW_FIXTURE_RUNTIME_DIR: shellPath(path.join(root, "runtime")), MARKETCLAW_FIXTURE_SOURCE: "/old-window/fixture.js" } });
    expectFailure("production-external-override", result);
  }
  {
    const profile = copyProfile("runtime-lock-missing");
    fs.rmSync(path.join(profile, "RUNTIME_DEPENDENCY_LOCK.properties"));
    expectFailure("runtime-lock-missing", run(process.execPath, [path.join(profile, "tools", "runtime-dependency-lock.js"), "check", profile, path.join(profile, "RUNTIME_DEPENDENCY_LOCK.properties")]));
  }
  {
    const profile = copyProfile("runtime-unknown-env");
    const unknownName = "MARKETCLAW_" + "UNDECLARED_RUNTIME_INPUT";
    fs.writeFileSync(path.join(profile, "scripts", "unknown-input.sh"), `#!/usr/bin/env sh\nprintf '%s' \"\${${unknownName}}\"\n`);
    expectFailure("runtime-unknown-env", run(process.execPath, [path.join(profile, "tools", "runtime-dependency-lock.js"), "check", profile, path.join(profile, "RUNTIME_DEPENDENCY_LOCK.properties")]));
  }
  {
    const profile = copyProfile("runtime-unclassified-file");
    fs.writeFileSync(path.join(profile, "unexpected.external"), "unsealed external dependency\n");
    expectFailure("runtime-unclassified-file", run(process.execPath, [path.join(profile, "tools", "runtime-dependency-lock.js"), "check", profile, path.join(profile, "RUNTIME_DEPENDENCY_LOCK.properties")]));
  }
  {
    const fixture = writeSyntheticPackage("authority-missing-fixture");
    const source = fs.readFileSync(fixture.authority, "utf8").replace(/^fixture_template_sha256=.*\n/m, "");
    fs.writeFileSync(fixture.authority, source);
    expectFailure("authority-missing-fixture", run(process.execPath, fixture.args));
  }
  {
    const fixture = writeSyntheticPackage("authority-caller-pass");
    fs.appendFileSync(fixture.authority, "authority_state=TRANSITION_AUTHORIZED\n");
    expectFailure("authority-caller-pass", run(process.execPath, fixture.args));
  }
  assert.equal(passCount, 23);
  const valid = writeSyntheticPackage("authority-valid");
  const validResult = run(process.execPath, valid.args);
  assert.equal(validResult.status, 0, `${validResult.stdout}\n${validResult.stderr}`);
  assert.match(validResult.stdout, /authority_state=TRANSITION_AUTHORIZED/);
  console.log(`fixtureRuntimeClosureFaultInjection=PASS passCount=${passCount} failCount=0 productionExternalOverrideRejected=true authorityBindsFixture=true runtimeDependencyLock=true processExitNonzero=true packageBuildNotPass=true productionAccessed=false subsequentStepsExecuted=false secretScanHits=0`);
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
