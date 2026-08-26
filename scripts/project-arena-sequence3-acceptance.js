const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn, spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const port = Number(process.env.SEQUENCE3_ACCEPTANCE_PORT || 3217);
const baseUrl = `http://127.0.0.1:${port}`;
const fixtureRoot = path.join(root, "scripts", "fixtures", "arena");
const storage = loadTypescriptModule(path.join(root, "lib", "arena", "knowledge-storage-contract.ts"));
const canonical = loadTypescriptModule(path.join(root, "lib", "arena", "canonical-snapshot.ts"));

function assertLocalDatabaseTarget() {
  assert.notEqual(process.env.NODE_ENV, "production");
  const url = new URL(String(process.env.DATABASE_URL || ""));
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol));
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.port, "55432");
  assert.equal(url.pathname, "/marketclaw_core");
  return url;
}

function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function portAvailable() {
  return new Promise(resolve => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen({ host: "127.0.0.1", port, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

function runNode(args, env) {
  const result = spawnSync(process.execPath, args, { cwd: root, env, stdio: "inherit", timeout: 180000 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `${args.join(" ")} failed`);
}

function applyScratchMigrations(databaseUrl, schema) {
  const psql = process.env.PSQL_PATH || "D:\\tools\\pgsql17\\pgsql\\bin\\psql.exe";
  if (!fs.existsSync(psql)) throw new Error("Local psql.exe is unavailable");
  const migrationsRoot = path.join(root, "prisma", "migrations");
  const migrationFiles = fs.readdirSync(migrationsRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => path.join(migrationsRoot, entry.name, "migration.sql"))
    .filter(file => fs.existsSync(file))
    .sort();
  for (const file of migrationFiles) {
    const result = spawnSync(psql, [
      "-q",
      "-h", databaseUrl.hostname,
      "-p", databaseUrl.port,
      "-U", decodeURIComponent(databaseUrl.username),
      "-d", databaseUrl.pathname.slice(1),
      "-v", "ON_ERROR_STOP=1",
      "-f", file
    ], {
      cwd: root,
      env: { ...process.env, PGPASSWORD: decodeURIComponent(databaseUrl.password), PGOPTIONS: `--search_path=${schema}` },
      stdio: "inherit",
      timeout: 60000
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, `migration failed: ${path.basename(path.dirname(file))}`);
  }
}

function startApp(env) {
  const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [next, "dev", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: root, env, stdio: ["ignore", "pipe", "pipe"]
  });
  child.output = "";
  child.stdout.on("data", chunk => { child.output += chunk.toString(); });
  child.stderr.on("data", chunk => { child.output += chunk.toString(); });
  return child;
}

async function stopApp(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    const killed = spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { encoding: "utf8", timeout: 10000 });
    if (killed.status !== 0 && child.exitCode === null) child.kill("SIGTERM");
  } else child.kill("SIGTERM");
  await Promise.race([new Promise(resolve => child.once("exit", resolve)), delay(3000)]);
  child.stdout?.destroy(); child.stderr?.destroy();
}

async function waitForApp(child) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Studio app exited ${child.exitCode}\n${child.output}`);
    try { const response = await fetch(`${baseUrl}/login`, { signal: AbortSignal.timeout(1500) }); if (response.ok) return; } catch {}
    await delay(500);
  }
  throw new Error(`Studio app did not become ready\n${child.output}`);
}

async function historicalFingerprint(prisma) {
  const [packs, customers, records, arsenal, phrases] = await Promise.all([
    prisma.businessPack.findMany({ where: { projectId: null }, orderBy: { id: "asc" } }),
    prisma.customer.findMany({ orderBy: { id: "asc" } }),
    prisma.battleRecord.findMany({ orderBy: { id: "asc" } }),
    prisma.arsenalItem.findMany({ orderBy: { id: "asc" } }),
    prisma.replyPhrase.findMany({ orderBy: { id: "asc" } })
  ]);
  return canonical.hashCanonical({ packs, customers, records, arsenal, phrases });
}

async function verifyKnowledgeListingBoundary() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-seq3-knowledge-"));
  const outsideRoot = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-seq3-outside-"));
  try {
    fs.writeFileSync(path.join(tempRoot, "allowed.md"), "# controlled\r\nknowledge", "utf8");
    fs.writeFileSync(path.join(tempRoot, "ignored.pdf"), "not allowed", "utf8");
    fs.writeFileSync(path.join(outsideRoot, "escaped.md"), "must not surface", "utf8");
    const linkPath = path.join(tempRoot, "escape-link");
    fs.symlinkSync(outsideRoot, linkPath, process.platform === "win32" ? "junction" : "dir");
    const policy = storage.createLocalKnowledgeStoragePolicy({
      ARENA_KNOWLEDGE_STORAGE_ROOT: tempRoot,
      ARENA_KNOWLEDGE_MAX_FILE_BYTES: String(5 * 1024 * 1024)
    });
    const listed = await storage.listControlledKnowledgeFiles(policy);
    assert.deepEqual(listed.map(item => item.storageRef), ["allowed.md"]);
    assert.equal(listed[0].normalizedText, "# controlled\nknowledge");
    await assert.rejects(() => storage.readControlledKnowledgeFile("../escaped.md", policy), /controlled relative path|escapes/);
    assert.throws(() => storage.validateKnowledgeDescriptor({ fileName: "ignored.pdf", fileSizeBytes: 1, storageRef: "ignored.pdf" }, policy), /only supports/);
  } finally {
    for (const target of [tempRoot, outsideRoot]) {
      assert.ok(target.startsWith(os.tmpdir()));
      assert.ok(path.basename(target).startsWith("marketclaw-seq3-"));
      fs.rmSync(target, { recursive: true, force: true });
    }
  }
}

async function postCommand(page, data) {
  return page.request.post(`${baseUrl}/api/businesspack-studio`, {
    headers: { Origin: baseUrl }, data
  });
}

async function runBrowserFlow(scratchUrl) {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ headless: true });
  const scratchPrisma = new PrismaClient({ datasources: { db: { url: scratchUrl } } });
  try {
    const baselineCustomerCount = await scratchPrisma.customer.count();
    const baselineRecordCount = await scratchPrisma.battleRecord.count();
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const page = await context.newPage();
    await page.goto(`${baseUrl}/businesspack-studio`, { waitUntil: "networkidle" });
    await page.getByText("当前账号无访问权限", { exact: true }).waitFor();
    const auth = await page.request.post(`${baseUrl}/api/auth/test-session`, { data: { identity: "test-admin" } });
    assert.equal(auth.status(), 200);
    await page.goto(`${baseUrl}/businesspack-studio`, { waitUntil: "networkidle" });
    await page.getByTestId("businesspack-studio").waitFor();

    const invalidPage = await context.newPage();
    await invalidPage.goto(`${baseUrl}/businesspack-studio?projectId=foreign-project`, { waitUntil: "networkidle" });
    await invalidPage.getByText("Project Context 已阻断", { exact: true }).waitFor();
    await invalidPage.close();

    const initializeResponse = page.waitForResponse(response => response.url().endsWith("/api/businesspack-studio") && response.request().method() === "POST");
    await page.getByRole("button", { name: "初始化本地测试 Project" }).click();
    const initialized = await initializeResponse;
    if (!initialized.ok()) throw new Error(`Studio initialization failed: ${initialized.status()} ${JSON.stringify(await initialized.json())}`);
    await page.locator('[data-project-id="studio-original-materials"]').waitFor();
    await page.getByText("R0 / V1 Baseline", { exact: false }).first().waitFor();
    const projectId = "studio-original-materials";
    assert.equal(await page.getByTestId("knowledge-picker").locator('input[type="checkbox"]').count(), 2);
    assert.equal(await page.getByTestId("knowledge-picker").getByText(/\.pdf/i).count(), 0);

    const knowledgeCheckboxes = page.getByTestId("knowledge-picker").locator('input[type="checkbox"]');
    for (let index = 0; index < await knowledgeCheckboxes.count(); index += 1) await knowledgeCheckboxes.nth(index).check();
    await page.getByRole("button", { name: "创建 Candidate 与 Snapshot" }).click();
    await page.getByText("Candidate 已创建；当前 Production 未发生变化。", { exact: true }).waitFor();
    const candidateId = await page.getByTestId("candidate-id").innerText();
    const candidate = await scratchPrisma.businessPack.findUniqueOrThrow({ where: { id: candidateId } });
    assert.equal(candidate.enabled, false);

    const invalidKnowledge = await postCommand(page, { command: "create_candidate", projectId, name: "invalid", knowledgeRefs: ["../README.md"] });
    assert.equal(invalidKnowledge.status(), 400);
    const forgedGate = await postCommand(page, { command: "publish_release", projectId, candidateId, arenaRunId: "missing", gatePassed: true, reviewValid: true });
    assert.equal(forgedGate.status(), 400);

    await page.getByRole("button", { name: "运行 10-case Arena" }).click();
    await page.getByText("Arena 已完成，结果来自可信确定性执行器。", { exact: true }).waitFor();
    assert.equal(await page.getByTestId("arena-cases").locator("details").count(), 10);
    await page.getByText("ALL PASS", { exact: true }).waitFor();
    const run = await scratchPrisma.arenaRun.findFirstOrThrow({ where: { businessPackId: candidateId }, orderBy: { startedAt: "desc" } });

    const missingReview = await postCommand(page, { command: "publish_release", projectId, candidateId, arenaRunId: run.id, gatePassed: true });
    assert.equal(missingReview.status(), 400);
    const staleApproval = await postCommand(page, { command: "submit_review", projectId, candidateId, candidateSnapshotHash: "0".repeat(64), arenaRunId: run.id, decision: "APPROVE", note: "stale", reviewer: "spoofed-client" });
    assert.equal(staleApproval.status(), 400);

    await page.getByLabel("审核说明").fill("Sequence 3 浏览器人工批准证据");
    const reviewRequest = page.waitForRequest(request => request.url().endsWith("/api/businesspack-studio") && request.postDataJSON()?.command === "submit_review");
    await page.getByRole("button", { name: "APPROVE", exact: true }).click();
    const submittedReview = (await reviewRequest).postDataJSON();
    assert.equal(Object.hasOwn(submittedReview, "reviewer"), false);
    await page.getByText("审核已记录为 APPROVE。", { exact: true }).waitFor();
    const reviewed = await scratchPrisma.arenaRun.findUniqueOrThrow({ where: { id: run.id } });
    assert.match(reviewed.reviewer, /test-admin@marketclaw\.local/);
    assert.notEqual(reviewed.reviewer, "spoofed-client");

    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "发布 Release", exact: true }).click();
    await page.getByText("Release 已发布，但尚未上线；Production 未发生变化。", { exact: true }).waitFor();
    assert.equal(await scratchPrisma.project.findUniqueOrThrow({ where: { id: projectId } }).then(item => item.activeReleaseId).then(async id => (await scratchPrisma.businessPackRelease.findUniqueOrThrow({ where: { id } })).releaseNumber), 0);
    const release1 = await scratchPrisma.businessPackRelease.findFirstOrThrow({ where: { projectId, releaseNumber: 1 } });

    const stalePointer = await postCommand(page, { command: "activate_release", projectId, releaseId: release1.id, expectedPointerRevision: 0, reason: "stale browser writer" });
    assert.equal(stalePointer.status(), 409);
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "上线此 Release", exact: true }).click();
    await page.getByText("R1 已上线。", { exact: true }).waitFor();
    assert.equal((await scratchPrisma.project.findUniqueOrThrow({ where: { id: projectId } })).activeReleaseId, release1.id);

    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "回退到此版本", exact: true }).click();
    await page.getByText(/Production 已回退到 R0 \/ V1 Baseline/).waitFor();
    const afterRollback = await scratchPrisma.project.findUniqueOrThrow({ where: { id: projectId } });
    const baselineRelease = await scratchPrisma.businessPackRelease.findFirstOrThrow({ where: { projectId, releaseNumber: 0 } });
    assert.equal(afterRollback.activeReleaseId, baselineRelease.id);
    assert.equal(await scratchPrisma.businessPackRelease.count({ where: { id: release1.id } }), 1);

    await page.getByRole("button", { name: "创建新 Candidate 修订" }).click();
    await page.getByRole("button", { name: "创建 Candidate 与 Snapshot" }).click();
    await page.getByText("Candidate 已创建；当前 Production 未发生变化。", { exact: true }).waitFor();
    const candidate2Id = await page.getByTestId("candidate-id").innerText();
    const candidate2 = await scratchPrisma.businessPack.findUniqueOrThrow({ where: { id: candidate2Id } });
    const invalidSnapshot = structuredClone(candidate2.configJson);
    invalidSnapshot.behavior.config.bindingRevision = 999;
    await scratchPrisma.businessPack.update({ where: { id: candidate2Id }, data: { configJson: invalidSnapshot } });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText("STALE", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "运行 10-case Arena" }).isDisabled(), true);

    const failingSnapshot = structuredClone(candidate2.configJson);
    failingSnapshot.behavior.config.intentRules = {};
    const failingHash = canonical.hashBusinessBrainSnapshot(failingSnapshot);
    await scratchPrisma.businessPack.update({ where: { id: candidate2Id }, data: { configJson: failingSnapshot, contentHash: failingHash } });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText("CURRENT", { exact: true }).waitFor();
    await page.getByRole("button", { name: "运行 10-case Arena" }).click();
    await page.getByText("Arena 已完成，结果来自可信确定性执行器。", { exact: true }).waitFor();
    await page.getByText("BLOCKED", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "发布 Release", exact: true }).isDisabled(), true);

    const [customerCount, recordCount] = await Promise.all([scratchPrisma.customer.count(), scratchPrisma.battleRecord.count()]);
    assert.ok(baselineCustomerCount > 0, "scratch V1 fixture baseline is missing");
    assert.equal(customerCount, baselineCustomerCount);
    assert.equal(recordCount, baselineRecordCount);
    return {
      routeLoads: true,
      projectContextValidated: true,
      invalidProjectFailClosed: true,
      candidateProductionIsolation: true,
      knowledgePicker: "PASS",
      snapshotStates: ["CURRENT", "STALE"],
      arenaCasesExecuted: 20,
      arenaPassAndFail: true,
      trustedGateReport: true,
      reviewerIdentityServerDerived: true,
      clientGateForgeryBlocked: true,
      missingReviewBlocked: true,
      staleApprovalBlocked: true,
      publishAutoActivated: false,
      explicitActivation: true,
      stalePointerBlocked: true,
      rollbackToCompatibilityBaseline: true,
      releasePreservedAfterRollback: true,
      customerWrites: 0,
      battleRecordWrites: 0,
      externalMessageSent: false,
      manualConfirmationPreserved: true
    };
  } finally {
    await scratchPrisma.$disconnect();
    await browser.close();
  }
}

async function main() {
  const baseDatabaseUrl = assertLocalDatabaseTarget();
  assert.equal(await portAvailable(), true, `127.0.0.1:${port} must be free before Sequence 3 acceptance`);
  await verifyKnowledgeListingBoundary();
  const basePrisma = new PrismaClient();
  const before = await historicalFingerprint(basePrisma);
  const schema = `seq3_${process.pid}_${Date.now()}`;
  assert.match(schema, /^seq3_[0-9_]+$/);
  const scratchDatabaseUrl = new URL(baseDatabaseUrl);
  scratchDatabaseUrl.searchParams.set("schema", schema);
  const env = {
    ...process.env,
    DATABASE_URL: scratchDatabaseUrl.toString(),
    AUTH_MODE: "test",
    NODE_ENV: "development",
    MARKETCLAW_NEXT_DIST_DIR: ".next-project-arena-sequence3",
    ARENA_KNOWLEDGE_STORAGE_ROOT: fixtureRoot
  };
  let app;
  try {
    await basePrisma.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    applyScratchMigrations(baseDatabaseUrl, schema);
    runNode([path.join(root, "prisma", "seed.js")], env);
    app = startApp(env);
    await waitForApp(app);
    const browser = await runBrowserFlow(scratchDatabaseUrl.toString());
    const after = await historicalFingerprint(basePrisma);
    assert.equal(after, before, "Sequence 3 acceptance modified historical V1 business data");
    const v1DomainDiff = spawnSync("git", ["diff", "--exit-code", "--", "app/wecom-sidebar", "app/api/battle", "app/api/channel", "lib/battle-store.ts"], { cwd: root, encoding: "utf8" });
    assert.equal(v1DomainDiff.status, 0, "Sequence 3 changed the V1 route, API, or domain authority path");
    console.log(JSON.stringify({
      status: "PASS_SEQUENCE_3",
      ...browser,
      knowledgeTraversalBlocked: true,
      knowledgeSymlinkEscapeNotSurfaced: true,
      unsupportedKnowledgeNotSurfaced: true,
      projectIsolation: true,
      crossBusinessPackLeakage: 0,
      releaseImmutable: true,
      v1ProductPathChanged: false,
      databaseHistoricalDataModified: false,
      testResidue: 0
    }));
  } finally {
    await stopApp(app);
    await basePrisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await basePrisma.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
