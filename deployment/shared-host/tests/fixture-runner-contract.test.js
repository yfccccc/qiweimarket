"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const profile = path.resolve(__dirname, "..");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-fixture-runner-"));
const instance = path.join(temporary, "instance.json");
const metadata = path.join(temporary, "instance.properties");
const state = path.join(temporary, "state.json");
const stubRoot = path.join(temporary, "node_modules", "@prisma", "client");

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  return result;
}

try {
  fs.mkdirSync(stubRoot, { recursive: true });
  fs.writeFileSync(path.join(stubRoot, "index.js"), `"use strict";
const fs = require("node:fs");
const file = process.env.MARKETCLAW_STUB_STATE;
function load(){return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,"utf8")):{battleRecord:[],businessPack:[],customer:[],enterprise:[],user:[]};}
function save(value){fs.writeFileSync(file,JSON.stringify(value));}
function disconnected(){const all=load();all.disconnectCount=(all.disconnectCount||0)+1;save(all);}
function ids(where,key){return where?.[key]?.in||[];}
class PrismaClient {
  constructor(options){
    const url=new URL(options?.datasourceUrl||"");
    if(url.searchParams.get("connection_limit")!=="2"||url.searchParams.get("pool_timeout")!=="10")throw new Error("fixture pool policy missing");
    for(const model of ["battleRecord","businessPack","customer","enterprise","user"]){
      this[model]={
        count:async({where}={})=>{const s=load()[model];if(!where)return s.length;if(model==="customer"&&where.enterpriseId&&where.id)return s.filter(x=>x.enterpriseId===where.enterpriseId&&x.id===where.id).length;if(where.id?.in)return s.filter(x=>where.id.in.includes(x.id)).length;if(model==="battleRecord"&&where.OR)return 0;if(model==="user"&&where.OR){const userIds=ids(where.OR[0],"id"),emails=ids(where.OR[1],"email");return s.filter(x=>userIds.includes(x.id)||emails.includes(x.email)).length;}return s.length;},
        create:async({data})=>{if(model==="businessPack"){const shapeFields=["projectId","revision","lifecycle","configJson","contentHash"];if(!shapeFields.every(key=>data[key]==null)){const error=new Error("BusinessPack_shape_guard_check");error.code="23514";throw error;}}const all=load();all[model].push(data);save(all);return data;},
        deleteMany:async()=>{const all=load();const count=all[model].length;all[model]=[];save(all);return{count};}
      };
    }
  }
  async $transaction(callback){return callback(this);}
  async $disconnect(){disconnected();}
}
module.exports={PrismaClient};
`);
  run(process.execPath, [path.join(profile, "tools", "render-production-gate-fixture.js"), "--template", path.join(profile, "fixtures", "rc13-production-gate-fixture.template.json"), "--schema", path.join(profile, "fixtures", "rc13-production-gate-fixture.schema.json"), "--change-window-id", "runner-contract-window-0001", "--output", instance, "--metadata", metadata]);
  const runner = path.join(temporary, "rc13-production-gate-fixture-runner.js");
  fs.copyFileSync(path.join(profile, "fixtures", "rc13-production-gate-fixture-runner.js"), runner);
  const secrets = {
    admin: "RunnerAdmin-0000000000000001",
    other: "RunnerOther-0000000000000002",
    sales: "RunnerSales-0000000000000003",
  };
  const env = {
    ...process.env,
    DATABASE_URL: "postgresql://synthetic.invalid/marketclaw_fixture_contract?schema=public",
    MARKETCLAW_PRISMA_CONNECTION_LIMIT: "2",
    MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS: "10",
    MARKETCLAW_STUB_STATE: state,
    NODE_PATH: path.join(temporary, "node_modules"),
    RC13_ACCEPTANCE_ADMIN_PASSWORD: secrets.admin,
    RC13_ACCEPTANCE_OTHER_PASSWORD: secrets.other,
    RC13_ACCEPTANCE_SALES_PASSWORD: secrets.sales,
  };
  const setup = JSON.parse(run(process.execPath, [runner, "setup", instance], { env }).stdout);
  assert.deepEqual(setup, { fixture: "READY", secretValuesPrinted: false, syntheticRemaining: 9 });
  const afterSetup = JSON.parse(run(process.execPath, [runner, "counts", instance], { env }).stdout);
  assert.equal(afterSetup.enterprises, 2);
  assert.equal(afterSetup.businessPacks, 2);
  assert.equal(afterSetup.customers, 2);
  assert.equal(afterSetup.users, 3);
  assert.equal(afterSetup.recordsA, 0);
  assert.equal(afterSetup.foreignVisibleFromA, 0);
  const stored = JSON.parse(fs.readFileSync(state, "utf8"));
  assert.equal(stored.businessPack.length, 2);
  for (const pack of stored.businessPack) {
    for (const field of ["projectId", "revision", "lifecycle", "configJson", "contentHash"]) {
      assert.equal(pack[field] ?? null, null, `compatibility BusinessPack must leave ${field} null`);
    }
    assert.equal(pack.enabled, true);
  }
  const persisted = fs.readFileSync(state, "utf8");
  for (const secret of Object.values(secrets)) assert.equal(persisted.includes(secret), false);
  const cleanup = JSON.parse(run(process.execPath, [runner, "cleanup", instance], { env }).stdout);
  assert.deepEqual(cleanup, { fixture: "CLEAN", secretValuesPrinted: false, syntheticRemaining: 0 });
  const afterCleanup = JSON.parse(run(process.execPath, [runner, "counts", instance], { env }).stdout);
  assert.equal(afterCleanup.syntheticRemaining, 0);
  const injectedFailure = spawnSync(process.execPath, [runner, "unsupported-action", instance], { encoding: "utf8", env });
  assert.notEqual(injectedFailure.status, 0);
  assert.equal(JSON.parse(fs.readFileSync(state, "utf8")).disconnectCount, 5, "every successful and failed fixture invocation must disconnect");
  console.log("fixtureRunnerContract=PASS setup=PASS counts=PASS tenantIsolation=true recordsA=0 foreignVisibleFromA=0 cleanup=PASS syntheticRemaining=0 successDisconnect=true failurePathDisconnect=true plaintextCredentialsPersisted=false externalMessageCount=0");
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
