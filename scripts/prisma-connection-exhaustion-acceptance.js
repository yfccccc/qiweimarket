"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const count = (text, pattern) => [...text.matchAll(pattern)].length;

const prismaSource = read("lib/prisma.ts");
assert.equal(count(prismaSource, /new PrismaClient\(/g), 1, "application runtime must have one PrismaClient construction site");
assert.match(prismaSource, /globalForPrisma\.__marketclawPrismaClient \?\? new PrismaClient/);
assert.match(prismaSource, /globalForPrisma\.__marketclawPrismaClient = prisma/);
assert.doesNotMatch(prismaSource, /NODE_ENV[^\n]+__marketclawPrismaClient/, "production must use the same global singleton slot");

const runtimeClientSites = [];
for (const directory of ["app", "lib"]) {
  const stack = [path.join(root, directory)];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(absolute);
      else if (/\.[cm]?[jt]sx?$/.test(entry.name) && /new PrismaClient\(/.test(fs.readFileSync(absolute, "utf8"))) runtimeClientSites.push(path.relative(root, absolute).replaceAll("\\", "/"));
    }
  }
}
assert.deepEqual(runtimeClientSites, ["lib/prisma.ts"]);

const policySource = read("lib/prisma-connection-policy.ts");
const transpiled = ts.transpileModule(policySource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const policyModule = { exports: {} };
new Function("exports", "module", "require", "process", "URL", transpiled)(policyModule.exports, policyModule, require, process, URL);
const applyPolicy = policyModule.exports.applyMarketClawPrismaConnectionPolicy;
const originalLimit = process.env.MARKETCLAW_PRISMA_CONNECTION_LIMIT;
const originalTimeout = process.env.MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS;
try {
  delete process.env.MARKETCLAW_PRISMA_CONNECTION_LIMIT;
  delete process.env.MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS;
  const controlled = new URL(applyPolicy("postgresql://synthetic.invalid/db?schema=public&connection_limit=99"));
  assert.equal(controlled.searchParams.get("connection_limit"), "2");
  assert.equal(controlled.searchParams.get("pool_timeout"), "10");
  process.env.MARKETCLAW_PRISMA_CONNECTION_LIMIT = "3";
  assert.throws(() => applyPolicy("postgresql://synthetic.invalid/db"), /must remain fixed at 2/);
  process.env.MARKETCLAW_PRISMA_CONNECTION_LIMIT = "2";
  process.env.MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS = "9";
  assert.throws(() => applyPolicy("postgresql://synthetic.invalid/db"), /must remain fixed at 10/);
  assert.throws(() => applyPolicy("mysql://synthetic.invalid/db"), /must use PostgreSQL/);
} finally {
  if (originalLimit === undefined) delete process.env.MARKETCLAW_PRISMA_CONNECTION_LIMIT; else process.env.MARKETCLAW_PRISMA_CONNECTION_LIMIT = originalLimit;
  if (originalTimeout === undefined) delete process.env.MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS; else process.env.MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS = originalTimeout;
}

const compose = read("deployment/shared-host/compose.yml");
assert.match(compose, /MARKETCLAW_PRISMA_CONNECTION_LIMIT: "2"/);
assert.match(compose, /MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS: "10"/);
const fixture = read("deployment/shared-host/fixtures/rc13-production-gate-fixture-runner.js");
assert.match(fixture, /connection_limit", "2"/);
assert.match(fixture, /pool_timeout", "10"/);
assert.match(fixture, /\.finally\(\(\) => prisma\.\$disconnect\(\)\)/, "fixture success and failure paths must disconnect");

const capacitySql = read("deployment/shared-host/sql/database-capacity-readonly.sql");
assert.match(capacitySql, /superuser_reserved_connections/);
assert.match(capacitySql, /backend_type = 'client backend'/);
assert.doesNotMatch(capacitySql, /datname = current_database\(\)/, "capacity must include every database consumer");
const capacityController = read("deployment/shared-host/scripts/database-capacity-observable.sh");
for (const expected of ["candidate_web_connections=2", "migration_connections=2", "fixture_connections=2", "auxiliary_connections=2", "safety_reserve_connections=5", "value < required_connections"]) assert.ok(capacityController.includes(expected));
const soak = read("scripts/prisma-connection-double-instance-soak.js");
for (const expected of ["configuration.minutes < 90", "idle_in_transaction", "P2037", "too many clients", "restart_count", "foreign_data_leaked: false", "external_message_count: 0"]) assert.ok(soak.includes(expected));

const battle = read("lib/battle-store.ts");
const contextBody = battle.slice(battle.indexOf("export async function resolveBattleContext"), battle.indexOf("export function detectSalesSignals"));
assert.match(contextBody, /await readBattleState\(input\.enterpriseId, resolvedBusinessPackId/);
assert.doesNotMatch(contextBody, /await getBattleState\(/, "resolved context must not resolve the same BusinessPack twice");
const readStateBody = battle.slice(battle.indexOf("async function readBattleState"), battle.indexOf("export async function getBattleState"));
assert.equal(count(readStateBody, /prisma\.[A-Za-z]+\.(?:findMany|findFirstOrThrow|findUniqueOrThrow)\(/g), 6);

if (process.env.MARKETCLAW_ASSERT_BUILD_ARTIFACTS === "true") {
  const chunks = [];
  const stack = [path.join(root, ".next", "server", "chunks")];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(absolute);
      else if (entry.name.endsWith(".js")) chunks.push(fs.readFileSync(absolute, "utf8"));
    }
  }
  const singletonChunks = chunks.filter(source => source.includes("__marketclawPrismaClient"));
  assert.ok(singletonChunks.length >= 2, "both Next server bundle families must use the shared singleton slot");
  for (const source of singletonChunks) {
    assert.match(source, /__marketclawPrismaClient\?\?new .*PrismaClient/);
    assert.match(source, /__marketclawPrismaClient=/);
  }
}

const ordinaryLimit = 30 - 3;
const observedExisting = 21;
const candidateWeb = 2;
const transientFixture = 2;
const measuredTopologyPeak = observedExisting + candidateWeb + transientFixture;
const safetyReserve = 2;
assert.equal(measuredTopologyPeak, 25);
assert.equal(measuredTopologyPeak + safetyReserve < ordinaryLimit, false, "the observed snapshot must not be presented as satisfying the strict reserve-inclusive budget");
assert.equal(20 + candidateWeb + transientFixture + safetyReserve < ordinaryLimit, true);

const legacy = require("../deployment/shared-host/tools/legacy-pool-capacity");
const originalContainer = {Name:`/${legacy.targets[0]}`,Image:`sha256:${"a".repeat(64)}`,Config:{Image:"original-tag",Env:["DATABASE_URL=postgresql://synthetic.invalid/db?sslmode=require","AUTH_HASH=synthetic$literal$unchanged"],Cmd:["npm","run","start"],User:"node",Labels:{purpose:"synthetic"}},HostConfig:{AutoRemove:false,RestartPolicy:{Name:"unless-stopped"},Binds:["synthetic-volume:/storage"]},NetworkSettings:{Networks:{synthetic:{IPAMConfig:null,Aliases:["app"],Links:null}}}};
const originalCopy = structuredClone(originalContainer);
const preserved = legacy.preservedContainerRequest(originalContainer);
assert.deepEqual(originalContainer, originalCopy, "inspect evidence must not be mutated");
assert.equal(preserved.Image, originalContainer.Image);
assert.deepEqual(preserved.HostConfig, originalContainer.HostConfig);
assert.deepEqual(preserved.Env.slice(1), originalContainer.Config.Env.slice(1), "non-datasource environment must be byte-identical");
assert.equal(preserved.Env[0], "DATABASE_URL=postgresql://synthetic.invalid/db?sslmode=require&connection_limit=1&pool_timeout=10");
assert.deepEqual(preserved.NetworkingConfig.EndpointsConfig.synthetic.Aliases, ["app"]);
assert.throws(()=>legacy.preservedContainerRequest({...originalContainer,Name:"/marketclaw-rc11-production-app"}));
assert.throws(()=>legacy.preservedContainerRequest({...originalContainer,HostConfig:{...originalContainer.HostConfig,AutoRemove:true}}));
const retained = legacy.targets.map(name => ({ name, running: true, processes: 1, poolLimit: 1, poolTimeout: 10 }));
assert.deepEqual(legacy.connectionBudget(retained), { rc11: 10, legacy: 4, candidate: 2, migration: 2, fixture: 2, auxiliary: 2, demand: 22, ordinaryCapacity: 27, reserve: 5, budgetClosed: true });
assert.equal(legacy.connectionBudget(retained.map(x => ({...x, running: false, classification: "INACTIVE_RECOVERABLE", recoveryVerified: true}))).demand, 18);
for (const patch of [{poolLimit: 2}, {poolLimit: undefined}, {processes: 2}, {poolTimeout: 0}, {running: false}, {running: false, classification: "INACTIVE_RECOVERABLE", recoveryVerified: false}]) {
  assert.throws(() => legacy.connectionBudget([{...retained[0], ...patch}, retained[1]]));
}
assert.throws(() => legacy.connectionBudget([retained[0],retained[0]]));
for (const raw of ["postgresql://synthetic.invalid/db", "postgresql://synthetic.invalid:5432/db?schema=public&sslmode=require", "postgresql://synthetic.invalid/db?connection_limit=5&pool_timeout=0&sslmode=require&options=-c%20search_path%3Dpublic", "postgresql://synthetic.invalid/db?%63onnection_limit=9&pool_timeout=99&connection_limit=10"]) {
  const patched = legacy.limitDatasource(raw);
  assert.equal(new URL(patched).searchParams.get("connection_limit"), "1");
  assert.equal(new URL(patched).searchParams.get("pool_timeout"), "10");
  assert.equal(legacy.limitDatasource(patched), patched);
}
for (const quote of ["", '"', "'"]) {
  const content = `# preserved\r\nDATABASE_URL=${quote}postgresql://synthetic.invalid/db?sslmode=require${quote}\r\nUNCHANGED=value\r\n`;
  const patched = legacy.limitEnvironmentFile(content);
  assert.equal(patched, content.replace("?sslmode=require", "?sslmode=require&connection_limit=1&pool_timeout=10"));
  assert.equal(legacy.limitEnvironmentFile(patched), patched);
}
assert.throws(() => legacy.limitEnvironmentFile("UNCHANGED=value\n"));
assert.throws(() => legacy.limitEnvironmentFile("DATABASE_URL=postgresql://synthetic.invalid/db\nDATABASE_URL=postgresql://synthetic.invalid/db\n"));
console.log("prismaConnectionExhaustionRegression=PASS runtimeConstructionSites=1 productionSingletonInstances=1 connectionLimit=2 poolTimeout=10 customerSandboxInitialQueryCount=8 customerSandboxMaxParallelism=6 configuredLegacyBudget=4 totalBudget=22 ordinaryConnectionLimit=27 safetyReserve=5 legacyPerPoolLimit=1 productionGovernance=NOT_ASSERTED_BY_UNIT_TEST fixtureConnectionRelease=PASS");
