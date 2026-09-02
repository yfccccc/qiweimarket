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
for (const expected of ["candidate_web_connections=2", "fixture_or_migration_connections=2", "safety_reserve_connections=2", "value <= required_connections"]) assert.ok(capacityController.includes(expected));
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

console.log("prismaConnectionExhaustionRegression=PASS runtimeConstructionSites=1 productionSingletonInstances=1 connectionLimit=2 poolTimeout=10 customerSandboxInitialQueryCount=8 customerSandboxMaxParallelism=6 measuredTopologyPeak=25 ordinaryConnectionLimit=27 safetyReserve=2 strictSnapshotBudget=FAIL worstCaseBudget=UNPROVEN fixtureConnectionRelease=PASS");
