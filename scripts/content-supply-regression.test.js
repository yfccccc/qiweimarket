const assert = require("node:assert/strict");
const test = require("node:test");
const { randomBytes, randomUUID, createHash, createHmac } = require("node:crypto");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");
const root = path.resolve(__dirname,"..");
const { validateArsenalEnvelope,sealArsenalEnvelope,canonicalJson,ARSENAL_PATH } = loadTypescriptModule(path.join(root,"lib/integration/arsenal-envelope-v1.ts"));
const { receiveContentSupply,intakeMappings,boundedJson } = loadTypescriptModule(path.join(root,"lib/integration/content-supply-intake.ts"));
const { listSuppliedArsenal,suppliedArsenalAction,availableArsenalWhere,assertSameOrigin,rejectSuppliedSendRecord } = loadTypescriptModule(path.join(root,"lib/integration/arsenal-access.ts"));
let db, admin, schema, env;
const secret = randomBytes(48).toString("base64url"), otherSecret = randomBytes(48).toString("base64url");
const who = {enterpriseId:"qa-enterprise-a",userId:"qa-admin-a",role:"admin"};
const sales = {...who,userId:"qa-sales-a",role:"sales"};
function envelope(overrides={}) {
  const id = randomUUID();
  return sealArsenalEnvelope({contractVersion:"1.0-marketclaw",eventType:"ASSET_APPROVED",deliveryId:id,idempotencyKey:id,sourceSystem:"CONTENT_SUPPLY_PLATFORM",sourceTenantId:"qa-source-a",assetId:randomUUID(),assetVersion:1,assetType:"SALES_MATERIAL_CARD",
    title:"[QA 合成] 样品检查资料",summary:"仅用于软件测试，不代表实际企业能力",body:"[QA 合成] 样品检查先核对规格，再记录问题。",factBoundary:"合成测试流程；不得对外使用，不构成成果或承诺。",
    factReferences:[{factId:"qa-fact",statement:"[QA 合成] 检查流程要求记录规格。"}],evidenceReferences:[{evidenceId:"qa-fact",materialId:"qa-material",locator:"QA fixture 第一段",contentHash:createHash("sha256").update("synthetic").digest("hex")}],
    approvalStatus:"APPROVED",approvedAt:new Date(Date.now()-2000).toISOString(),allowedUsage:["MARKETCLAW_INTERNAL_SALES"],allowedConsumers:["MARKETCLAW"],
    validFrom:new Date(Date.now()-1000).toISOString(),expiresAt:new Date(Date.now()+3600000).toISOString(),withdrawnAt:null,createdAt:new Date().toISOString(),...overrides});
}
function request(p,options={}) {
  const raw = typeof p === "string" ? p : canonicalJson(p), timestamp=options.timestamp || new Date().toISOString(), nonce=options.nonce || randomBytes(24).toString("base64url");
  const hash=createHash("sha256").update(raw).digest("hex");
  const signature=createHmac("sha256",options.secret || secret).update(["POST",ARSENAL_PATH,timestamp,nonce,hash].join("\n")).digest("hex");
  return new Request("http://127.0.0.1:3000"+ARSENAL_PATH,{method:"POST",headers:{"content-type":"application/json","x-content-timestamp":timestamp,"x-content-nonce":nonce,"x-content-body-sha256":hash,"x-content-signature":signature,...options.headers},body:raw});
}
async function ingest(p,options) { return receiveContentSupply(db,request(p,options),env); }
async function itemFor(p) { return db.arsenalItem.findFirstOrThrow({where:{enterpriseId:who.enterpriseId,sourceAssetId:p.assetId,sourceVersion:p.assetVersion}}); }
function reseal(p,changes) { const {checksum,...unsigned}=p; return sealArsenalEnvelope({...unsigned,...changes}); }
function code(expected) { return error => error.code === expected; }
test.before(async () => {
  const url = new URL(process.env.DATABASE_URL || "");
  assert.ok(["localhost","127.0.0.1"].includes(url.hostname) && /test|acceptance|_qa$|^\/marketclaw_ci$/.test(url.pathname),"refuse non-test database");
  schema="qa_cs_"+randomBytes(8).toString("hex");
  admin=new PrismaClient({datasourceUrl:url.toString()});
  await admin.$executeRawUnsafe('CREATE SCHEMA "'+schema+'"');
  url.searchParams.set("schema",schema);
  const migrated=spawnSync(process.execPath,[path.join(root,"node_modules/prisma/build/index.js"),"migrate","deploy"],{cwd:root,env:{...process.env,DATABASE_URL:url.toString()},encoding:"utf8",windowsHide:true});
  assert.equal(migrated.status,0,migrated.stderr+migrated.stdout);
  db=new PrismaClient({datasourceUrl:url.toString()});
  env={DATABASE_URL:url.toString(),MARKETCLAW_RUNTIME_MODE:"NONPROD",CONTENT_SUPPLY_INTAKE_MODE:"HTTP_NONPROD",CONTENT_SUPPLY_MAPPINGS:JSON.stringify([
    {sourceTenantId:"qa-source-a",enterpriseId:who.enterpriseId,businessPackId:"qa-pack-a",enabled:true,secret},
    {sourceTenantId:"qa-source-b",enterpriseId:"qa-enterprise-b",businessPackId:"qa-pack-b",enabled:true,secret:otherSecret}])};
  await db.enterprise.createMany({data:[{id:who.enterpriseId,name:"QA enterprise A"},{id:"qa-enterprise-b",name:"QA enterprise B"}]});
  await db.user.createMany({data:[{id:who.userId,enterpriseId:who.enterpriseId,name:"QA admin",email:"qa-admin-a@example.invalid",role:"admin"},{id:sales.userId,enterpriseId:who.enterpriseId,name:"QA sales",email:"qa-sales-a@example.invalid",role:"sales"},{id:"qa-admin-b",enterpriseId:"qa-enterprise-b",name:"QA admin B",email:"qa-admin-b@example.invalid",role:"admin"}]});
  await db.businessPack.createMany({data:[{id:"qa-pack-a",enterpriseId:who.enterpriseId,name:"QA pack A"},{id:"qa-pack-b",enterpriseId:"qa-enterprise-b",name:"QA pack B"}]});
});
test.after(async () => {
  if(db) await db.$disconnect();
  if(admin) { if(/^qa_cs_[a-f0-9]{16}$/.test(schema)) await admin.$executeRawUnsafe('DROP SCHEMA "'+schema+'" CASCADE'); await admin.$disconnect(); }
});
test("contract: valid package, strict fields/version/checksum/evidence",() => {
  const p=envelope(); assert.deepEqual(validateArsenalEnvelope(p),p);
  for(const changed of [{contractVersion:"2"},{assetVersion:0},{body:"tampered"},{mediaManifest:[]},{factReferences:[]},{approvalStatus:"DRAFT"},{allowedConsumers:["DIGITAL_STORE"]},{allowedUsage:[]}]) assert.throws(()=>validateArsenalEnvelope({...p,...changed}));
  const missing={...p};delete missing.sourceTenantId;assert.throws(()=>validateArsenalEnvelope(missing));
});

test("browser origin: listening-host normalization allowed; cross-site, missing and forwarded host denied",() => {
  const make=headers=>new Request("http://localhost:3100/api/arsenal/content-supply",{headers});
  assert.doesNotThrow(()=>assertSameOrigin(make({host:"127.0.0.1:3100",origin:"http://127.0.0.1:3100"})));
  for(const headers of [{host:"127.0.0.1:3100"},{host:"127.0.0.1:3100",origin:"null"},
    {host:"127.0.0.1:3100",origin:"http://attacker.invalid"},
    {host:"127.0.0.1:3100",origin:"https://127.0.0.1:3100"},
    {host:"127.0.0.1:3100",origin:"http://127.0.0.1:3101"},
    {host:"127.0.0.1:3100",origin:"http://attacker.invalid","x-forwarded-host":"attacker.invalid"}])
    assert.throws(()=>assertSameOrigin(make(headers)),code("ORIGIN_DENIED"));
});
test("auth: default, weak secret, wrong runtime and nonlocal database fail closed",() => {
  assert.throws(()=>intakeMappings({}));
  assert.throws(()=>intakeMappings({...env,MARKETCLAW_RUNTIME_MODE:"PRODUCTION"}));
  assert.throws(()=>intakeMappings({...env,DATABASE_URL:"postgresql://qa@remote.invalid/test"}));
  const maps=JSON.parse(env.CONTENT_SUPPLY_MAPPINGS); maps[0].secret="fixed-test-secret";assert.throws(()=>intakeMappings({...env,CONTENT_SUPPLY_MAPPINGS:JSON.stringify(maps)}));
});
test("auth: missing, bad signature, tampered hash, expired timestamp denied",async () => {
  for(const options of [{headers:{"x-content-signature":""}},{secret:otherSecret},{headers:{"x-content-body-sha256":"0".repeat(64)}},{timestamp:new Date(Date.now()-120000).toISOString()}]) await assert.rejects(ingest(envelope(),options),code("SERVICE_AUTH_DENIED"));
});
test("auth: persistent nonce blocks replay even across concurrent requests",async () => {
  const p=envelope(),nonce=randomBytes(24).toString("base64url");
  const results=await Promise.allSettled([ingest(p,{nonce}),ingest(p,{nonce})]);assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.filter(r=>r.status==="rejected"&&r.reason.code==="NONCE_REPLAY").length,1);
});
test("tenant: key for A cannot inject into B; unknown/disabled mapping denied",async () => {
  await assert.rejects(ingest(envelope({sourceTenantId:"qa-source-b"})),code("SERVICE_AUTH_DENIED"));
  await assert.rejects(ingest(envelope({sourceTenantId:"unmapped"})),code("SERVICE_AUTH_DENIED"));
  const maps=JSON.parse(env.CONTENT_SUPPLY_MAPPINGS);maps[0].enabled=false;
  await assert.rejects(receiveContentSupply(db,request(envelope()),{...env,CONTENT_SUPPLY_MAPPINGS:JSON.stringify(maps)}),code("SERVICE_AUTH_DENIED"));
});
test("tenant: disabled pack denied and no content created",async () => {
  await db.businessPack.update({where:{id:"qa-pack-b"},data:{enabled:false}});
  try { await assert.rejects(ingest(envelope({sourceTenantId:"qa-source-b"}),{secret:otherSecret}),code("MAPPING_UNAVAILABLE")); } finally { await db.businessPack.update({where:{id:"qa-pack-b"},data:{enabled:true}}); }
});
test("idempotency: two workers and repeated delivery create one Arsenal row",async () => {
  const p=envelope();const results=await Promise.all([ingest(p),ingest(p)]);assert.equal(results[0].receiptId,results[1].receiptId);
  assert.equal(await db.arsenalItem.count({where:{sourceAssetId:p.assetId}}),1);
  const again=await ingest(reseal(p,{deliveryId:randomUUID(),idempotencyKey:randomUUID()}));assert.equal(again.receiptId,results[0].receiptId);
  await assert.rejects(ingest(reseal(p,{body:"[QA] rewritten"})),code("IDEMPOTENCY_CONFLICT"));
});
test("lifecycle: intake draft, role/confirmation gates, clipboard not send",async () => {
  const p=envelope();await ingest(p);const item=await itemFor(p);
  assert.equal(item.status,"draft");assert.equal(await db.battleRecord.count(),0);
  await assert.rejects(suppliedArsenalAction(db,sales,{id:item.id,action:"REVIEW",confirmed:true}),code("REVIEW_FORBIDDEN"));
  await assert.rejects(suppliedArsenalAction(db,sales,{id:item.id,action:"PREPARE_COPY",confirmed:true}),code("DRAFT_NOT_USABLE"));
  await assert.rejects(suppliedArsenalAction(db,who,{id:item.id,action:"REVIEW",confirmed:false}),code("HUMAN_CONFIRMATION_REQUIRED"));
  await assert.rejects(suppliedArsenalAction(db,{...who,role:"business-system"},{id:item.id,action:"REVIEW",confirmed:true}),code("ROLE_DENIED"));
  assert.equal(await db.contentSupplyAudit.count({where:{actorId:who.userId,action:"ROLE_DENIED"}}),1);
  await suppliedArsenalAction(db,who,{id:item.id,action:"REVIEW",confirmed:true});
  const prep=await suppliedArsenalAction(db,sales,{id:item.id,action:"PREPARE_COPY",confirmed:true});assert.equal(prep.body,p.body);
  assert.equal(await db.contentSupplyAudit.count({where:{arsenalId:item.id,action:"HUMAN_CONFIRMED_CLIPBOARD_COPY_NOT_SENT"}}),0);
  await assert.rejects(suppliedArsenalAction(db,sales,{id:item.id,action:"CONFIRM_COPY",confirmed:true,operationId:randomUUID()}),code("COPY_AUTHORIZATION_EXPIRED"));
  await suppliedArsenalAction(db,sales,{id:item.id,action:"CONFIRM_COPY",confirmed:true,operationId:prep.operationId});
  await suppliedArsenalAction(db,sales,{id:item.id,action:"CONFIRM_COPY",confirmed:true,operationId:prep.operationId});
  assert.equal(await db.contentSupplyAudit.count({where:{arsenalId:item.id,action:"HUMAN_CONFIRMED_CLIPBOARD_COPY_NOT_SENT"}}),1);
  assert.equal(await db.battleRecord.count(),0);
});
test("tenant: known Arsenal ID cannot be read, reviewed or copied across enterprise",async () => {
  const p=envelope();await ingest(p);const item=await itemFor(p),other={...who,enterpriseId:"qa-enterprise-b",userId:"qa-admin-b"};
  assert.ok(!(await listSuppliedArsenal(db,other)).items.some(i=>i.id===item.id));
  await assert.rejects(suppliedArsenalAction(db,other,{id:item.id,action:"REVIEW",confirmed:true}),code("ASSET_UNAVAILABLE"));
});
test("immutability: ORM/SQL cannot overwrite facts, evidence, review or delete history",async () => {
  const p=envelope();await ingest(p);const item=await itemFor(p);
  for(const data of [{script:"forged"},{sourceEnvelope:{}},{sourceAssetId:"other"},{enterpriseId:"qa-enterprise-b"},{status:"published"}]) await assert.rejects(db.arsenalItem.update({where:{id:item.id},data}));
  await assert.rejects(db.$executeRawUnsafe('UPDATE "ArsenalItem" SET "sourceChecksum"=$1 WHERE id=$2',"0".repeat(64),item.id));
  await assert.rejects(db.arsenalItem.delete({where:{id:item.id}}));
  await suppliedArsenalAction(db,who,{id:item.id,action:"REVIEW",confirmed:true});
  await assert.rejects(db.arsenalItem.update({where:{id:item.id},data:{reviewedBy:"forged"}}));
  assert.deepEqual((await itemFor(p)).sourceEnvelope,p);
});
test("versions: new draft supersedes old, old delivery cannot reactivate it",async () => {
  const p=envelope();await ingest(p);const old=await itemFor(p);await suppliedArsenalAction(db,who,{id:old.id,action:"REVIEW",confirmed:true});
  const next=reseal(p,{deliveryId:randomUUID(),idempotencyKey:randomUUID(),assetVersion:2,eventType:"ASSET_UPDATED",body:"[QA] revised verified instruction"});
  await ingest(next);assert.equal((await itemFor(next)).status,"draft");assert.equal((await itemFor(p)).sourceState,"SUPERSEDED");
  await ingest(p);assert.equal((await itemFor(p)).sourceState,"SUPERSEDED");
  await assert.rejects(ingest(reseal(p,{deliveryId:randomUUID(),idempotencyKey:randomUUID(),eventType:"ASSET_UPDATED"})),code("STALE_ASSET_VERSION"));
});
test("withdrawal: disables recommend/copy; stale owner cannot confirm; trace retained",async () => {
  const p=envelope();await ingest(p);const item=await itemFor(p);await suppliedArsenalAction(db,who,{id:item.id,action:"REVIEW",confirmed:true});
  const prep=await suppliedArsenalAction(db,sales,{id:item.id,action:"PREPARE_COPY",confirmed:true});
  const withdrawn=reseal(p,{deliveryId:randomUUID(),idempotencyKey:randomUUID(),eventType:"ASSET_WITHDRAWN",withdrawnAt:new Date().toISOString()});
  assert.equal((await ingest(withdrawn)).status,"WITHDRAWN");
  assert.equal(await db.arsenalItem.count({where:{id:item.id,...availableArsenalWhere()}}),0);
  await assert.rejects(suppliedArsenalAction(db,sales,{id:item.id,action:"CONFIRM_COPY",confirmed:true,operationId:prep.operationId}),code("ASSET_UNAVAILABLE"));
  assert.deepEqual((await itemFor(p)).sourceEnvelope,p);assert.equal(await db.contentSupplyDelivery.count({where:{sourceAssetId:p.assetId}}),2);
});
test("expiry: event accepted as tombstone, expired content cannot enter or resurrect",async () => {
  const p=envelope({validFrom:new Date(Date.now()-50000).toISOString(),expiresAt:new Date(Date.now()-1000).toISOString()});
  await assert.rejects(ingest(p),code("ASSET_NOT_ACTIVE"));
  const expired=reseal(p,{eventType:"ASSET_EXPIRED",deliveryId:randomUUID(),idempotencyKey:randomUUID()});
  assert.equal((await ingest(expired)).status,"EXPIRED");assert.equal(await db.arsenalItem.count({where:{sourceAssetId:p.assetId}}),0);
});
test("resource boundaries: invalid JSON, overlarge streamed body and unsupported media fields",async () => {
  await assert.rejects(boundedJson(request("not-json")),code("INVALID_JSON"));
  await assert.rejects(boundedJson(request("x".repeat(131073))),code("BODY_TOO_LARGE"));
  const p=envelope();await assert.rejects(ingest({...p,mediaManifest:[{downloadUrl:"http://remote.invalid"}]}),code("INCOMPATIBLE_FIELDS"));
});
test("audit: append-only, no secrets or request bodies in audit/error fields",async () => {
  const rows=await db.contentSupplyAudit.findMany();assert.ok(rows.length>0);
  const serialized=JSON.stringify(rows);assert.ok(!serialized.includes(secret)&&!serialized.includes(otherSecret)&&!serialized.includes("x-content-signature"));
  await assert.rejects(db.contentSupplyAudit.update({where:{id:rows[0].id},data:{action:"forged"}}));
});
test("composite FK: foreign enterprise/pack cannot receive transport history",async () => {
  const p=envelope();await ingest(p);const receipt=await db.contentSupplyDelivery.findFirstOrThrow({where:{sourceAssetId:p.assetId}});
  await assert.rejects(db.contentSupplyDelivery.create({data:{...receipt,id:randomUUID(),deliveryId:randomUUID(),idempotencyKey:randomUUID(),sourceAssetId:randomUUID(),businessPackId:"qa-pack-b"}}));
  const item=await itemFor(p);
  await assert.rejects(db.contentSupplyAudit.create({data:{enterpriseId:"qa-enterprise-b",arsenalId:item.id,action:"QA_FORGED"}}));
  await assert.rejects(db.contentSupplyAudit.create({data:{enterpriseId:"qa-enterprise-b",actorId:who.userId,action:"QA_FORGED"}}));
  await assert.rejects(db.contentSupplyAudit.create({data:{arsenalId:item.id,action:"QA_MISSING_TENANT"}}));
  await assert.rejects(db.arsenalItem.update({where:{id:item.id},data:{reviewedBy:"qa-admin-b",reviewedAt:new Date(),status:"published"}}));
  await assert.rejects(db.arsenalItem.create({data:{enterpriseId:who.enterpriseId,businessPackId:"qa-pack-a",title:"QA",category:"QA",description:"QA",script:"QA",status:"draft",sourceAssetId:randomUUID(),sourceTenantId:"qa-source-a",sourceState:"ACTIVE"}}));
});
test("expiry: signed upstream fact invalidation immediately removes rights before scheduled expiry",async () => {
  const p=envelope();await ingest(p);const item=await itemFor(p);
  await suppliedArsenalAction(db,who,{id:item.id,action:"REVIEW",confirmed:true});
  const expired=reseal(p,{eventType:"ASSET_EXPIRED",deliveryId:randomUUID(),idempotencyKey:randomUUID()});
  assert.equal((await ingest(expired)).status,"EXPIRED");
  assert.equal(await db.arsenalItem.count({where:{id:item.id,...availableArsenalWhere()}}),0);
  await assert.rejects(suppliedArsenalAction(db,sales,{id:item.id,action:"PREPARE_COPY",confirmed:true}),code("ASSET_UNAVAILABLE"));
  assert.deepEqual((await itemFor(p)).sourceEnvelope,p);
});
test("expiry: time-bound recommendation query rejects the version even without an event worker",async () => {
  const p=envelope();await ingest(p);const item=await itemFor(p);
  await suppliedArsenalAction(db,who,{id:item.id,action:"REVIEW",confirmed:true});
  assert.equal(await db.arsenalItem.count({where:{id:item.id,...availableArsenalWhere(new Date(Date.parse(p.expiresAt)+1))}}),0);
  await db.businessPack.update({where:{id:"qa-pack-a"},data:{enabled:false}});
  try {
    assert.equal(await db.arsenalItem.count({where:{id:item.id,...availableArsenalWhere()}}),0);
    assert.equal((await listSuppliedArsenal(db,sales)).items.find(i=>i.id===item.id).envelope,null);
    await assert.rejects(suppliedArsenalAction(db,sales,{id:item.id,action:"PREPARE_COPY",confirmed:true}),code("ASSET_UNAVAILABLE"));
  }finally{await db.businessPack.update({where:{id:"qa-pack-a"},data:{enabled:true}});}
});

test("generic send history rejects imported draft, approved and withdrawn IDs instead of silently dropping them",async()=>{
  const p=envelope();await ingest(p);const item=await itemFor(p);
  await assert.rejects(rejectSuppliedSendRecord(db,who.enterpriseId,"qa-pack-a",[item.id]),code("SOURCE_ASSET_REQUIRES_HUMAN_COPY"));
  await suppliedArsenalAction(db,who,{id:item.id,action:"REVIEW",confirmed:true});
  await assert.rejects(rejectSuppliedSendRecord(db,who.enterpriseId,"qa-pack-a",[item.id]),code("SOURCE_ASSET_REQUIRES_HUMAN_COPY"));
  await ingest(reseal(p,{eventType:"ASSET_WITHDRAWN",withdrawnAt:new Date().toISOString(),deliveryId:randomUUID(),idempotencyKey:randomUUID()}));
  await assert.rejects(rejectSuppliedSendRecord(db,who.enterpriseId,"qa-pack-a",[item.id]),code("SOURCE_ASSET_REQUIRES_HUMAN_COPY"));
  assert.equal(await db.contentSupplyAudit.count({where:{arsenalId:item.id,action:"GENERIC_SEND_RECORD_DENIED"}}),3);
  assert.equal(await db.battleRecord.count(),0);
});
