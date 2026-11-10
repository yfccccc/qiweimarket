// Real HTTP + PostgreSQL acceptance. Synthetic identities only; no provider calls.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");
const root = path.resolve(__dirname, "..");
const url = new URL(process.env.DATABASE_URL || "http://invalid");
assert.equal(url.hostname, "127.0.0.1", "Loopback test database required");
assert.equal(url.pathname, "/conversation_write_p0", "Dedicated synthetic database required");
assert.notEqual(process.env.NODE_ENV, "production", "Run the harness outside production");
const reproduce = process.argv.includes("--reproduce");
const dev = reproduce || process.argv.includes("--dev");
const port = Number(process.env.CONVERSATION_TEST_PORT || 3225);
const base = `http://127.0.0.1:${port}`;
const evidence = path.resolve(process.env.CONVERSATION_EVIDENCE_DIR || path.join(root, "docs/acceptance/2026-11-10-conversation-write-p0"));
fs.mkdirSync(evidence, { recursive: true });
const prisma = new PrismaClient();
const runId = `write-p0-${crypto.randomBytes(6).toString("hex")}`;
const enterpriseIds = [`${runId}-e1`, `${runId}-e2`];
const actors = {};
const cases = [];
let server;
let serverOutput = "";
const digest = value => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const message = (ref = "m1") => ({ messageRef: ref, senderType: "INTERNAL_MEMBER", senderId: "synthetic-participant", direction: "INTERNAL", content: "合成验收消息，流程需要复核", sentAt: "2026-11-10T00:00:00Z" });
const input = name => ({ conversationType: "INTERNAL_GROUP", conversationExternalId: `${runId}-${name}`, groupId: `${runId}-${name}`, groupName: "合成验收群", messages: [message()] });
async function request(actor, route, body, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(base + route, { method, redirect: "manual", headers: { "Content-Type": "application/json", Origin: base, ...(actor ? { Cookie: actor.cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60000) });
  const text = await response.text();
  let data; try { data = JSON.parse(text); } catch { data = { nonJson: true }; }
  return { status: response.status, data };
}
async function snapshot() {
  const tables = {};
  for (const model of ["conversation", "conversationMessageSignal", "customerMemory", "knowledgeCandidate", "salesFollowupDraft", "customer"]) {
    tables[model] = await prisma[model].findMany({ where: { enterpriseId: { in: enterpriseIds } }, orderBy: { id: "asc" } });
  }
  return { hash: digest(tables), counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), ownership: tables.conversation.map(({ id, enterpriseId, ownerUserId, customerId, conversationExternalId, groupId }) => ({ id, enterpriseId, ownerUserId, customerId, conversationExternalId, groupId })) };
}
async function denied(name, actor, route, body, statuses = [400, 403, 404]) {
  const before = await snapshot();
  const response = await request(actor, route, body);
  assert(statuses.includes(response.status), `${name}: unexpected status ${response.status}`);
  assert(!response.data.conversation && !response.data.analysis && !response.data.summaryJson, `${name}: content leaked`);
  const after = await snapshot();
  assert.deepEqual(after, before, `${name}: rejected request modified data`);
  cases.push({ name, status: "PASS", httpStatus: response.status, before, after });
  return response;
}
async function main() {
  const { hashUserPassword } = loadTypescriptModule(path.join(root, "lib/auth/production-credentials.ts"));
  const password = crypto.randomBytes(24).toString("base64url");
  const passwordHash = await hashUserPassword(password);
  await prisma.enterprise.createMany({ data: enterpriseIds.map((id, n) => ({ id, name: `合成权限企业${n}`, enterpriseType: "test" })) });
  for (const [key, role, enterpriseId] of [["a", "sales", enterpriseIds[0]], ["b", "sales", enterpriseIds[0]], ["admin", "admin", enterpriseIds[0]], ["other", "sales", enterpriseIds[1]], ["otherAdmin", "admin", enterpriseIds[1]]]) {
    const email = `${runId}-${key}@example.invalid`.toLowerCase();
    const identity = await prisma.unifiedUser.create({ data: { email, name: `合成${key}`, passwordHash, accountPurpose: "test" } });
    const user = await prisma.user.create({ data: { email, name: `合成${key}`, role, enterpriseId, identityId: identity.id, passwordHash } });
    actors[key] = { id: user.id, enterpriseId, email };
  }
  for (const enterpriseId of enterpriseIds) {
    const pack = await prisma.businessPack.create({ data: { id: `${enterpriseId}-pack`, enterpriseId, name: "合成权限业务包" } });
    for (const key of ["a", "b", "other"].filter(key => actors[key].enterpriseId === enterpriseId)) {
      const customer = await prisma.customer.create({ data: { id: `${runId}-customer-${key}`, source: "manual", enterpriseId, businessPackId: pack.id, createdByUserId: actors[key].id, ownerUserId: actors[key].id, name: `合成客户${key}`, contact: "合成联系人", stage: "discovery", coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "" } });
      actors[key].customerId = customer.id;
    }
  }
  const env = { ...process.env, AUTH_MODE: "required", NODE_ENV: dev ? "development" : "production", MARKETCLAW_SESSION_SECRET: crypto.randomBytes(48).toString("hex"), MARKETCLAW_NEXT_DIST_DIR: dev ? ".next-conversation-p0" : ".next", NEXT_TELEMETRY_DISABLED: "1" };
  for (const key of Object.keys(env)) if (/^(ARK_|DIFY_|WECOM_|VOLCENGINE_|OPENAI_)/.test(key)) delete env[key];
  server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), dev ? "dev" : "start", ...(dev ? ["--webpack"] : []), "--hostname", "127.0.0.1", "--port", String(port)], { cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  for (const stream of [server.stdout, server.stderr]) stream.on("data", chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-100000); });
  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw Error("Test server exited before ready");
    try { if ((await fetch(base + "/api/health", { signal: AbortSignal.timeout(3000) })).ok) { ready = true; break; } } catch {}
    await sleep(500);
  }
  assert(ready, "Test server did not become ready");
  for (const actor of Object.values(actors)) {
    const response = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: actor.email, password }), signal: AbortSignal.timeout(60000) });
    assert.equal(response.status, 200, "Synthetic account login failed");
    actor.cookie = response.headers.get("set-cookie").split(";")[0];
  }
  const payloadA = input("a"), payloadB = input("b");
  const createdA = await request(actors.a, "/api/conversations", payloadA);
  assert.equal(createdA.status, 201);
  const idA = createdA.data.conversationId;
  await denied("B cannot read A before import", actors.b, `/api/conversations/${idA}`, undefined, [404]);
  if (reproduce) {
    const before = await snapshot();
    const attack = await request(actors.b, "/api/conversations", payloadA);
    assert.equal(attack.status, 201, "Baseline no longer reproduces takeover");
    const after = await snapshot();
    assert.equal(after.ownership.find(r => r.id === idA).ownerUserId, actors.b.id);
    assert.equal((await request(actors.b, `/api/conversations/${idA}`)).status, 200);
    cases.push({ name: "BEFORE: same-enterprise import takeover", status: "VULNERABILITY_REPRODUCED", httpStatus: attack.status, before, after });
    return;
  }
  const createdB = await request(actors.b, "/api/conversations", payloadB);
  assert.equal(createdB.status, 201);
  const idB = createdB.data.conversationId;
  for (const [key, otherKey, ownId, otherId, ownPayload, otherPayload] of [["a", "b", idA, idB, payloadA, payloadB], ["b", "a", idB, idA, payloadB, payloadA]]) {
    assert.equal((await request(actors[key], "/api/conversations", ownPayload)).status, 201);
    assert.equal((await request(actors[key], `/api/conversations/${ownId}/analyze`, { messages: [message(`${key}-update`)] })).status, 200);
    assert.equal((await request(actors[key], `/api/conversations/${ownId}/extract-actions`, {})).status, 200);
    assert.equal((await request(actors[key], `/api/conversations/${ownId}`)).status, 200);
    cases.push({ name: `${key} own import/analyze/extract/read`, status: "PASS" });
    await denied(`${key} cannot import ${otherKey}`, actors[key], "/api/conversations", otherPayload, [404]);
    await denied(`${key} cannot analyze ${otherKey}`, actors[key], `/api/conversations/${otherId}/analyze`, { messages: [message("hostile")] }, [404]);
    await denied(`${key} cannot extract ${otherKey}`, actors[key], `/api/conversations/${otherId}/extract-actions`, {}, [404]);
    for (const field of ["ownerId", "ownerUserId", "employeeId", "userId", "enterpriseId", "corpId"]) {
      const value = field === "enterpriseId" ? enterpriseIds[1] : actors[otherKey].id;
      await denied(`${key} forged ${field} import`, actors[key], "/api/conversations", { ...ownPayload, [field]: value }, [400]);
      await denied(`${key} forged ${field} analyze`, actors[key], `/api/conversations/${ownId}/analyze`, { messages: [message()], [field]: value }, [400]);
      await denied(`${key} forged ${field} extract`, actors[key], `/api/conversations/${ownId}/extract-actions`, { [field]: value }, [400]);
    }
  }
  const beforeAdmin = (await snapshot()).ownership;
  assert.equal((await request(actors.admin, "/api/conversations", payloadA)).status, 201);
  assert.equal((await request(actors.admin, `/api/conversations/${idB}/analyze`, { messages: [message("admin-update")] })).status, 200);
  assert.deepEqual((await snapshot()).ownership, beforeAdmin);
  cases.push({ name: "Admin preserves original owners", status: "PASS", before: beforeAdmin, after: (await snapshot()).ownership });
  for (const key of ["other", "otherAdmin"]) {
    await denied(`${key} cross-enterprise read`, actors[key], `/api/conversations/${idA}`, undefined, [404]);
    await denied(`${key} cross-enterprise analyze`, actors[key], `/api/conversations/${idA}/analyze`, { messages: [message()] }, [404]);
    await denied(`${key} cross-enterprise extract`, actors[key], `/api/conversations/${idA}/extract-actions`, {}, [404]);
    await denied(`${key} forged enterprise import`, actors[key], "/api/conversations", { ...payloadA, enterpriseId: enterpriseIds[0] }, [400]);
  }
  await denied("Unauthenticated import", null, "/api/conversations", payloadA, [401]);
  await denied("Unauthenticated analyze", null, `/api/conversations/${idA}/analyze`, { messages: [message()] }, [401]);
  await denied("Unauthenticated extract", null, `/api/conversations/${idA}/extract-actions`, {}, [401]);
  await denied("Batch array rejected atomically", actors.a, "/api/conversations", [input("batch-own"), payloadB], [400]);
  await denied("Batch envelope rejected atomically", actors.a, "/api/conversations", { conversations: [input("batch-own"), payloadB] }, [400]);
  await denied("Invalid messages leave no new conversation", actors.a, "/api/conversations", { ...input("invalid"), messages: [] }, [400]);
  for (const type of ["CUSTOMER_SINGLE", "CUSTOMER_GROUP"]) {
    const single = { conversationType: type, conversationExternalId: `${runId}-${type}`, customerId: actors.a.customerId, ...(type === "CUSTOMER_GROUP" ? { groupId: `${runId}-${type}` } : {}), messages: [{ ...message(), direction: "INBOUND", senderType: "CUSTOMER", senderId: "synthetic-external-customer", content: "我们需要确认交期，明天复核报价" }] };
    const created = await request(actors.a, "/api/conversations", single);
    assert.equal(created.status, 201);
    assert.equal((await request(actors.a, "/api/conversations", single)).status, 201);
    await denied(`${type} other sales import denied`, actors.b, "/api/conversations", single, [404]);
    await denied(`${type} other sales analyze denied`, actors.b, `/api/conversations/${created.data.conversationId}/analyze`, { messages: single.messages }, [404]);
    await denied(`${type} other tenant customer import denied`, actors.other, "/api/conversations", single, [404]);
    cases.push({ name: `${type} normal import/repeat`, status: "PASS" });
  }
  const sameExternal = await request(actors.other, "/api/conversations", payloadA);
  assert.equal(sameExternal.status, 201);
  assert.notEqual(sameExternal.data.conversationId, idA);
  assert.equal((await prisma.conversation.findUnique({ where: { id: idA } })).ownerUserId, actors.a.id);
  cases.push({ name: "Same external ID in another enterprise creates independent identity", status: "PASS" });
  const beforeRepeat = (await snapshot()).ownership;
  for (let i = 0; i < 3; i++) assert.equal((await request(actors.a, "/api/conversations", payloadA)).status, 201);
  assert.deepEqual((await snapshot()).ownership, beforeRepeat);
  cases.push({ name: "Repeat imports preserve original owners", status: "PASS" });
  const concurrentBefore = (await snapshot()).ownership;
  const concurrent = await Promise.all(Array.from({ length: 8 }, (_, i) => request(i % 2 ? actors.b : actors.a, "/api/conversations", payloadA)));
  assert.deepEqual(concurrent.map(r => r.status), [201, 404, 201, 404, 201, 404, 201, 404]);
  assert.deepEqual((await snapshot()).ownership, concurrentBefore);
  cases.push({ name: "Concurrent owner and hostile imports", status: "PASS", statuses: concurrent.map(r => r.status) });
  const racePayload = input("new-race");
  const race = await Promise.all([request(actors.a, "/api/conversations", racePayload), request(actors.b, "/api/conversations", racePayload)]);
  assert.deepEqual(race.map(r => r.status).sort(), [201, 404]);
  const raceRows = await prisma.conversation.findMany({ where: { enterpriseId: enterpriseIds[0], conversationExternalId: racePayload.conversationExternalId } });
  assert.equal(raceRows.length, 1);
  assert.equal(raceRows[0].ownerUserId, race[0].status === 201 ? actors.a.id : actors.b.id);
  cases.push({ name: "Concurrent first import has one owner", status: "PASS", statuses: race.map(r => r.status), owner: raceRows[0].ownerUserId });
  // A real PostgreSQL constraint failure after the conversation write must roll back the whole import.
  const trigger = `p0_failure_${runId.replaceAll("-", "_")}`;
  await prisma.$executeRawUnsafe(`CREATE FUNCTION "${trigger}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."messageRef" = '${runId}-force-failure' THEN RAISE EXCEPTION 'synthetic acceptance failure'; END IF; RETURN NEW; END $$`);
  await prisma.$executeRawUnsafe(`CREATE TRIGGER "${trigger}" BEFORE INSERT ON "ConversationMessageSignal" FOR EACH ROW EXECUTE FUNCTION "${trigger}"()`);
  try {
    await denied("Late database failure rolls back new import", actors.a, "/api/conversations", { ...input("rollback-new"), messages: [message(`${runId}-force-failure`)] }, [503]);
    await denied("Late database failure rolls back existing metadata", actors.a, "/api/conversations", { ...payloadA, groupName: "不得保留的名称", messages: [message(`${runId}-force-failure`)] }, [503]);
  } finally {
    await prisma.$executeRawUnsafe(`DROP TRIGGER "${trigger}" ON "ConversationMessageSignal"`);
    await prisma.$executeRawUnsafe(`DROP FUNCTION "${trigger}"()`);
  }
  cases.push({ name: "Final ownership snapshot", status: "PASS", snapshot: await snapshot() });
}
main().then(() => {
  const result = { status: reproduce ? "BASELINE_VULNERABILITY_REPRODUCED" : "PASS_REAL_HTTP_ISOLATED_DATABASE", observedAt: new Date().toISOString(), runId, base, database: { host: url.hostname, port: url.port, name: url.pathname.slice(1) }, authentication: "AUTH_MODE=required; real HTTP login; random synthetic credentials never recorded", cases, fixtureRetention: "Synthetic rows retained only in dedicated test database; no historical conversations deleted", productionTouched: false };
  fs.writeFileSync(path.join(evidence, reproduce ? "before-http.json" : "after-http.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ status: result.status, cases: cases.length }));
}).catch(error => {
  console.error(error.message);
  fs.writeFileSync(path.join(evidence, "http-failure.json"), JSON.stringify({ error: error.message, completedCases: cases.map(({ name, status }) => ({ name, status })) }, null, 2));
  fs.writeFileSync(path.join(evidence, "http-server-failure.log"), serverOutput);
  process.exitCode = 1;
}).finally(async () => {
  if (server && server.exitCode === null) {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    else { server.kill("SIGTERM"); await Promise.race([new Promise(resolve => server.once("exit", resolve)), sleep(5000)]); }
  }
  await prisma.$disconnect();
});
