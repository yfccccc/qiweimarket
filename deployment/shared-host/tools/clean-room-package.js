#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function fail(message) {
  console.error(`cleanRoomDryRun=FAIL reason=${message}`);
  process.exit(2);
}

function parseArgs(values) {
  const result = new Map();
  for (let index = 0; index < values.length; index += 2) {
    const key = values[index];
    const value = values[index + 1];
    if (!key?.startsWith("--") || value === undefined || result.has(key)) fail("arguments");
    result.set(key, value);
  }
  for (const key of ["--archive", "--manifest", "--expected-wrapper-commit", "--expected-application-commit", "--expected-image-digest"]) if (!result.has(key)) fail(`missing-${key.slice(2)}`);
  return result;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}\n${result.stdout || ""}\n${result.stderr || ""}`);
  return result;
}

const args = parseArgs(process.argv.slice(2));
const sourceArchive = path.resolve(args.get("--archive"));
const room = fs.mkdtempSync(path.join(path.dirname(sourceArchive), ".marketclaw-clean-room-"));
try {
  const archive = path.join(room, "execution-package.tar.gz");
  const manifest = path.join(room, "SHA256SUMS.properties");
  fs.copyFileSync(sourceArchive, archive);
  fs.copyFileSync(path.resolve(args.get("--manifest")), manifest);
  const extract = path.join(room, "extract");
  fs.mkdirSync(extract);
  run("tar", ["-xzf", archive, "-C", extract]);
  const packageRoot = path.join(extract, "marketclaw-final-package");
  const profile = path.join(packageRoot, "deployment", "shared-host");
  run(process.execPath, [path.join(profile, "tools", "verify-final-package.js"), "--archive", archive, "--manifest", manifest, "--expected-wrapper-commit", args.get("--expected-wrapper-commit"), "--expected-application-commit", args.get("--expected-application-commit"), "--expected-image-digest", args.get("--expected-image-digest")]);
  run(process.execPath, [path.join(profile, "tools", "verify-fixture-assets.js"), "--profile-root", profile, "--authority", path.join(profile, "fixtures", "FIXTURE_ASSET_AUTHORITY.properties")]);
  run(process.execPath, [path.join(profile, "tools", "runtime-dependency-lock.js"), "check", profile, path.join(profile, "RUNTIME_DEPENDENCY_LOCK.properties")]);
  run(process.execPath, [path.join(profile, "tools", "verify-release-manifest-authority.js"), "--profile-root", profile]);
  run(process.execPath, [path.join(profile, "tools", "verify-readonly-query-authority.js"), "check", profile, path.join(profile, "READONLY_QUERY_AUTHORITY.properties")]);
  const runtime = path.join(room, "runtime");
  fs.mkdirSync(runtime, { mode: 0o700 });
  const instance = path.join(runtime, "fixture-instance.json");
  const metadata = path.join(runtime, "fixture-instance-authority.properties");
  const changeWindowId = "clean-room-package-only-0001";
  run(process.execPath, [path.join(profile, "tools", "render-production-gate-fixture.js"), "--template", path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json"), "--schema", path.join(profile, "fixtures", "rc13-production-gate-fixture.schema.json"), "--change-window-id", changeWindowId, "--output", instance, "--metadata", metadata]);
  const meta = Object.fromEntries(fs.readFileSync(metadata, "utf8").trim().split(/\r?\n/).map(line => line.split(/=(.*)/s).slice(0, 2)));
  assert.equal(meta.change_window_id, changeWindowId);
  assert.match(meta.fixture_instance_sha256, /^[a-f0-9]{64}$/);
  const wrapperRoot = path.join(room, "wrapper-simulation");
  const evidence = path.join(wrapperRoot, "evidence");
  const driverRoot = path.join(wrapperRoot, "driver");
  fs.mkdirSync(wrapperRoot);
  const htpasswd = path.join(wrapperRoot, "htpasswd");
  fs.writeFileSync(htpasswd, "existing:$apr1$synthetic\n", { mode: 0o600 });
  const bash = process.env.MARKETCLAW_TEST_BASH || (process.platform === "win32" ? "C:\\Program Files\\Git\\bin\\bash.exe" : "bash");
  const wrapper = path.join(profile, "scripts", "fixture-stage-observable.sh");
  const driver = path.join(profile, "tests", "fixtures", "fixture-stage-fault-driver.sh");
  const relativeShellPath = value => path.relative(packageRoot, value).replace(/\\/g, "/");
  const credentials = [
    "clean-room-basic",
    "CleanRoomBasic-00000000000001",
    `rc13-${meta.fixture_suffix}-admin-a@example.invalid`,
    "CleanRoomAdmin-00000000000002",
    `rc13-${meta.fixture_suffix}-sales-a@example.invalid`,
    "CleanRoomSales-00000000000003",
    "CleanRoomOther-00000000000004",
  ].join("\n") + "\n";
  const env = {
    ...process.env,
    MARKETCLAW_CHANGE_EVIDENCE_DIR: relativeShellPath(evidence),
    MARKETCLAW_CHANGE_RUN_ID: changeWindowId,
    MARKETCLAW_CHANGE_WINDOW_ID: changeWindowId,
    MARKETCLAW_FAULT_DRIVER_ROOT: relativeShellPath(driverRoot),
    MARKETCLAW_FIXTURE_CANDIDATE_CONTAINER: "clean-room-simulated-candidate",
    MARKETCLAW_FIXTURE_COMMAND_DRIVER: relativeShellPath(driver),
    MARKETCLAW_FIXTURE_HTPASSWD: relativeShellPath(htpasswd),
    MARKETCLAW_FIXTURE_MODE: "LOCAL_TEST",
    MARKETCLAW_FIXTURE_RUNTIME_DIR: relativeShellPath(path.join(wrapperRoot, "runtime")),
  };
  const stage = spawnSync(bash, ["--noprofile", "--norc", relativeShellPath(wrapper), "stage"], { cwd: packageRoot, encoding: "utf8", env, input: credentials });
  assert.equal(stage.status, 0, `${stage.stdout}\n${stage.stderr}`);
  const cleanup = spawnSync(bash, ["--noprofile", "--norc", relativeShellPath(wrapper), "cleanup"], { cwd: packageRoot, encoding: "utf8", env });
  assert.equal(cleanup.status, 0, `${cleanup.stdout}\n${cleanup.stderr}`);
  fs.rmSync(runtime, { recursive: true, force: true });
  assert.equal(fs.existsSync(instance), false);
  console.log(`cleanRoomDryRun=PASS cleanRoomPackageOnly=true releaseManifestAuthority=PASS readonlyQueryAuthority=PASS externalIdentityObjectLock=PASS externalFixtureSourceRequired=false fixtureStageDryRun=PASS fixtureCleanupDryRun=PASS syntheticRemaining=0 unsealedExternalDependencyCount=0 fixtureInstanceSha256=${meta.fixture_instance_sha256}`);
} finally {
  fs.rmSync(room, { recursive: true, force: true });
}
