"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const sourceRoot = path.resolve(__dirname, "../../..");
const temporary = fs.mkdtempSync(path.join(path.dirname(sourceRoot), ".tmp-marketclaw-package-fail-closed-"));
const repo = path.join(temporary, "repo");
const outputRoot = path.join(temporary, "outputs");
const bash = process.env.MARKETCLAW_TEST_BASH || (process.platform === "win32" ? "C:\\Program Files\\Git\\bin\\bash.exe" : "bash");

function run(command, args, options = {}) {
  return spawnSync(command, args, { encoding: "utf8", ...options });
}

function isolatedGitEnvironment(overrides = {}) {
  const env = { ...process.env, ...overrides };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  return env;
}

function must(result, message) {
  assert.equal(result.status, 0, `${message}\nstdout=${result.stdout}\nstderr=${result.stderr}`);
  return result;
}

function git(args, options = {}) {
  return run("git", args, { cwd: repo, ...options, env: isolatedGitEnvironment(options.env) });
}

function bashPath(value) {
  const full = path.resolve(value).replace(/\\/g, "/");
  return process.platform === "win32" ? `/${full[0].toLowerCase()}${full.slice(2)}` : full;
}

function properties(file) {
  return new Map(fs.readFileSync(file, "utf8").trim().split(/\r?\n/).map(line => {
    const offset = line.indexOf("=");
    return [line.slice(0, offset), line.slice(offset + 1)];
  }));
}

function secretHits(directory) {
  const patterns = [
    /(?:AKIA|ASIA)[0-9A-Z]{16}/g,
    /gh[pousr]_[A-Za-z0-9]{20,}/g,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    /postgres(?:ql)?:\/\/[^:\s/]+:[^@\s]+@/gi,
  ];
  let hits = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) hits += secretHits(target);
    else if (entry.isFile()) {
      const text = fs.readFileSync(target, "utf8");
      for (const pattern of patterns) hits += (text.match(pattern) || []).length;
    }
  }
  return hits;
}

function invokeBuilder(caseName, injection, controller = "bash") {
  const directory = path.join(outputRoot, caseName);
  fs.mkdirSync(directory, { recursive: true });
  const archive = path.join(directory, "package.tar.gz");
  const manifest = path.join(directory, "manifest.properties");
  const status = path.join(directory, "status.properties");
  const env = {
    ...process.env,
    MARKETCLAW_PACKAGE_BUILD_MODE: "production",
    MARKETCLAW_PACKAGE_INJECT_FAILURE: injection,
  };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  let result;
  if (controller === "powershell") {
    const script = path.join(repo, "deployment", "shared-host", "scripts", "build-final-package.ps1");
    result = run("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Archive", archive, "-Manifest", manifest, "-Status", status], { cwd: repo, env });
  } else {
    const script = bashPath(path.join(repo, "deployment", "shared-host", "scripts", "build-final-package.sh"));
    result = run(bash, ["--noprofile", "--norc", "-c", 'export PATH=/usr/bin:/mingw64/bin:$PATH; exec bash "$@"', "bash", script, bashPath(archive), bashPath(manifest), bashPath(status)], { cwd: repo, env });
  }
  return { archive, directory, manifest, result, status, trace: `${status}.trace` };
}

function assertFailure(item, label, expectedLastStage) {
  assert.notEqual(item.result.status, 0, `${label} unexpectedly exited zero\n${item.result.stdout}\n${item.result.stderr}`);
  assert.equal(fs.existsSync(item.archive), false, `${label} created final package`);
  assert.ok(fs.existsSync(item.status), `${label} status missing\nstdout=${item.result.stdout}\nstderr=${item.result.stderr}`);
  const state = properties(item.status);
  assert.equal(state.get("packageBuild"), "FAIL", `${label} status was not FAIL`);
  assert.notEqual(state.get("process_exit_code"), "0", `${label} lost nonzero exit`);
  assert.equal(state.get("final_package_created"), "false");
  assert.equal(state.get("production_accessed"), "false");
  assert.equal(state.get("secret_scan_hits"), "0");
  const trace = fs.readFileSync(item.trace, "utf8").trim().split(/\r?\n/);
  assert.equal(trace.includes("PACKAGE_PASS"), false, `${label} executed a later PASS stage`);
  assert.equal(trace.at(-1), expectedLastStage, `${label} executed an unexpected downstream stage\nstdout=${item.result.stdout}\nstderr=${item.result.stderr}`);
  assert.equal(secretHits(item.directory), 0, `${label} secret scan hit`);
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

try {
  fs.mkdirSync(path.join(repo, "deployment"), { recursive: true });
  fs.cpSync(path.join(sourceRoot, "deployment", "shared-host"), path.join(repo, "deployment", "shared-host"), { recursive: true });
  must(run("git", ["init", "-b", "main", repo], { env: isolatedGitEnvironment() }), "git init");
  must(git(["config", "user.name", "MarketClaw Package Test"]), "git name");
  must(git(["config", "user.email", "package-test@example.invalid"]), "git email");
  must(git(["add", "deployment/shared-host"]), "git add");
  const commitEnv = { ...process.env, GIT_AUTHOR_DATE: "2026-08-31T00:00:00Z", GIT_COMMITTER_DATE: "2026-08-31T00:00:00Z" };
  must(git(["commit", "-m", "package test fixture"], { env: commitEnv }), "git commit");
  const priorCommit = must(git(["rev-parse", "HEAD"]), "prior sha").stdout.trim();
  must(git(["commit", "--allow-empty", "-m", "fixed main"], { env: { ...commitEnv, GIT_AUTHOR_DATE: "2026-08-31T00:00:01Z", GIT_COMMITTER_DATE: "2026-08-31T00:00:01Z" } }), "empty commit");
  const mainCommit = must(git(["rev-parse", "HEAD"]), "main sha").stdout.trim();
  must(git(["update-ref", "refs/remotes/origin/main", mainCommit]), "origin main");
  must(git(["checkout", "--detach", mainCommit]), "detach");
  fs.mkdirSync(outputRoot, { recursive: true });

  const injected = [
    ["file-copy-failure", "COPY_SOURCE"],
    ["mode-normalization-failure", "NORMALIZE_MODES"],
    ["tar-create-failure", "CREATE_TAR"],
    ["gzip-failure", "CREATE_GZIP"],
    ["manifest-generation-failure", "GENERATE_MANIFEST"],
    ["manifest-validation-failure", "VERIFY_ARCHIVE"],
    ["provenance-missing", "VERIFY_ARCHIVE"],
    ["provenance-format-error", "VERIFY_ARCHIVE"],
    ["embedded-wrapper-mismatch", "VERIFY_ARCHIVE"],
    ["application-commit-mismatch", "VERIFY_ARCHIVE"],
    ["image-digest-mismatch", "VERIFY_ARCHIVE"],
    ["validator-nonzero", "VERIFY_ARCHIVE"],
    ["cleanup-failure", "FINAL_CLEANUP"],
    ["err-exit-early", "VALIDATE_SOURCE"],
    ["atomic-rename-failure", "ATOMIC_RENAME"],
    ["release-authority-child-nonzero", "VALIDATE_SOURCE"],
  ];
  let passCount = 0;
  for (const [name, expectedLastStage] of injected) {
    const item = invokeBuilder(name, name);
    assertFailure(item, name, expectedLastStage);
    passCount += 1;
  }

  fs.writeFileSync(path.join(repo, "DIRTY_TEST_SENTINEL"), "dirty\n");
  const dirty = invokeBuilder("dirty-worktree", "none");
  assertFailure(dirty, "dirty-worktree", "VALIDATE_SOURCE");
  fs.rmSync(path.join(repo, "DIRTY_TEST_SENTINEL"));
  passCount += 1;

  must(git(["update-ref", "refs/remotes/origin/main", priorCommit]), "set non-main ref");
  const nonMain = invokeBuilder("source-not-origin-main", "none");
  assertFailure(nonMain, "source-not-origin-main", "VALIDATE_SOURCE");
  must(git(["update-ref", "refs/remotes/origin/main", mainCommit]), "restore main ref");
  passCount += 1;

  let powershellPropagation;
  if (process.platform === "win32") {
    const powershell = invokeBuilder("powershell-exit-propagation", "tar-create-failure", "powershell");
    assertFailure(powershell, "powershell-exit-propagation", "CREATE_TAR");
    powershellPropagation = "dynamic";
  } else {
    const controller = fs.readFileSync(path.join(repo, "deployment", "shared-host", "scripts", "build-final-package.ps1"), "utf8");
    assert.match(controller, /\$exitCode = \$LASTEXITCODE/);
    assert.match(controller, /exit \$exitCode/);
    assert.doesNotMatch(controller, /exit 0/);
    powershellPropagation = "static-non-windows";
  }
  passCount += 1;

  assert.equal(passCount, 19);
  const first = invokeBuilder("success-one", "none");
  assert.equal(first.result.status, 0, first.result.stderr);
  assert.equal(properties(first.status).get("packageBuild"), "PASS");
  assert.equal(properties(first.status).get("final_package_created"), "true");
  assert.match(first.result.stdout, new RegExp(`actual_embedded_wrapper_commit=${mainCommit}`));
  assert.match(first.result.stdout, /actual_embedded_application_commit=dab102e2127df62e17d8a2f7fb8b257538d303ac/);
  assert.match(first.result.stdout, /actual_embedded_image_digest=sha256:b15da26e9e2dfcd279ff3ec680dbf07617ce014795d3966d5d6ab900b21f7fd7/);
  const second = invokeBuilder("success-two", "none");
  assert.equal(second.result.status, 0, second.result.stderr);
  assert.equal(sha256(first.archive), sha256(second.archive), "deterministic package mismatch");
  assert.equal(sha256(first.manifest), sha256(second.manifest), "deterministic manifest mismatch");
  assert.equal(secretHits(first.directory), 0);
  assert.match(first.result.stdout, /fixture_authority=true/);
  assert.match(first.result.stdout, /runtime_dependency_closure=true/);
  assert.match(first.result.stdout, /release_manifest_authority=true/);
  assert.match(first.result.stdout, /external_identity_object_lock=true/);
  assert.match(first.result.stdout, /external_fixture_source_required=false/);
  const provenanceListing = run("tar", ["-tzf", first.archive], { encoding: "utf8" });
  assert.equal(provenanceListing.status, 0, provenanceListing.stderr);
  assert.match(provenanceListing.stdout, /^marketclaw-final-package\/PACKAGE_PROVENANCE\.properties$/m);
  assert.match(provenanceListing.stdout, /^marketclaw-final-package\/deployment\/shared-host\/fixtures\/FIXTURE_ASSET_AUTHORITY\.properties$/m);
  assert.match(provenanceListing.stdout, /^marketclaw-final-package\/deployment\/shared-host\/RUNTIME_DEPENDENCY_LOCK\.properties$/m);
  assert.match(provenanceListing.stdout, /^marketclaw-final-package\/deployment\/shared-host\/release\/RELEASE_MANIFEST_IDENTITY_AUTHORITY\.properties$/m);
  assert.match(provenanceListing.stdout, /^marketclaw-final-package\/deployment\/shared-host\/release\/EXTERNAL_IDENTITY_OBJECT_LOCK\.properties$/m);
  const cleanRoom = run(process.execPath, [path.join(repo, "deployment", "shared-host", "tools", "clean-room-package.js"), "--archive", first.archive, "--manifest", first.manifest, "--expected-wrapper-commit", mainCommit, "--expected-application-commit", "dab102e2127df62e17d8a2f7fb8b257538d303ac", "--expected-image-digest", "sha256:b15da26e9e2dfcd279ff3ec680dbf07617ce014795d3966d5d6ab900b21f7fd7"], { cwd: repo });
  assert.equal(cleanRoom.status, 0, `${cleanRoom.stdout}\n${cleanRoom.stderr}`);
  assert.match(cleanRoom.stdout, /cleanRoomDryRun=PASS/);
  assert.match(cleanRoom.stdout, /cleanRoomPackageOnly=true/);
  assert.match(cleanRoom.stdout, /externalFixtureSourceRequired=false/);
  assert.match(cleanRoom.stdout, /fixtureCleanupDryRun=PASS/);
  assert.match(cleanRoom.stdout, /syntheticRemaining=0/);
  console.log(`packageProvenanceFaultInjection=PASS passCount=${passCount} failCount=0 successfulBuildTest=true deterministicBuildMatch=true packageProvenanceEmbedded=true fixtureAuthorityEmbedded=true runtimeDependencyLockEmbedded=true releaseManifestAuthorityEmbedded=true externalIdentityObjectLockEmbedded=true cleanRoomPackageOnly=true cleanRoomDryRun=PASS fixtureCleanupDryRun=PASS syntheticRemaining=0 failClosedBuild=true powershellPropagation=${powershellPropagation} secretScanHits=0 productionAccessed=false`);
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
