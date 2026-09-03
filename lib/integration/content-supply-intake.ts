import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { PrismaClient, Prisma } from "@prisma/client";
import { ARSENAL_PATH, IntakeError, MAX_PACKAGE_BYTES, assetIdentity, validateArsenalEnvelope } from "@/lib/integration/arsenal-envelope-v1";

type Mapping = { sourceTenantId: string; enterpriseId: string; businessPackId: string; secret: string; enabled: boolean };
export function intakeMappings(env: NodeJS.ProcessEnv = process.env): Mapping[] {
  if (env.CONTENT_SUPPLY_INTAKE_MODE !== "HTTP_NONPROD" || env.MARKETCLAW_RUNTIME_MODE !== "NONPROD") throw new IntakeError("INTAKE_DISABLED",503);
  let db: URL; let mappings: Mapping[];
  try { db = new URL(env.DATABASE_URL || ""); mappings = JSON.parse(env.CONTENT_SUPPLY_MAPPINGS || ""); } catch { throw new IntakeError("INTAKE_CONFIGURATION",503); }
  if (!["localhost","127.0.0.1","[::1]"].includes(db.hostname) || !/test|acceptance|marketclaw_ci/.test(db.pathname)) throw new IntakeError("NONPROD_DATABASE_REQUIRED",503);
  if (!Array.isArray(mappings) || !mappings.length || mappings.length > 20) throw new IntakeError("INTAKE_CONFIGURATION",503);
  const seen = new Set<string>();
  for (const m of mappings) {
    if (!m || typeof m !== "object" || ["sourceTenantId","enterpriseId","businessPackId"].some(k => typeof m[k as keyof Mapping] !== "string" || !/^[a-zA-Z0-9:_-]{1,180}$/.test(String(m[k as keyof Mapping])))
      || typeof m.enabled !== "boolean" || typeof m.secret !== "string" || m.secret.length < 43 || m.secret.length > 256 || new Set(m.secret).size < 16 || /^(test|fixed|secret|password|change|example)/i.test(m.secret)
      || seen.has(m.sourceTenantId)) throw new IntakeError("INTAKE_CONFIGURATION",503);
    seen.add(m.sourceTenantId);
  }
  if (new Set(mappings.map(m => m.secret)).size !== mappings.length) throw new IntakeError("TENANT_KEYS_MUST_DIFFER",503);
  return mappings;
}
export async function boundedJson(request: Request, max = MAX_PACKAGE_BYTES) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new IntakeError("JSON_REQUIRED",415);
  if (Number(request.headers.get("content-length") || "0") > max) throw new IntakeError("BODY_TOO_LARGE",413);
  const reader = request.body?.getReader(); if (!reader) throw new IntakeError("BODY_REQUIRED",400);
  const chunks: Uint8Array[] = []; let total = 0; let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => { void reader.cancel(); reject(new IntakeError("BODY_TIMEOUT",408)); },5000); });
    while (true) {
      const { value, done } = await Promise.race([reader.read(),deadline]); if (done) break;
      total += value.length; if (total > max) throw new IntakeError("BODY_TOO_LARGE",413); chunks.push(value);
    }
    const raw = Buffer.concat(chunks).toString("utf8");
    try { return { raw, value: JSON.parse(raw) as unknown }; } catch { throw new IntakeError("INVALID_JSON",400); }
  } finally { clearTimeout(timer); await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}
function receipt(row: { id: string; status: string; receivedAt: Date }) {
  return { receiptId:row.id, status:row.status, receivedAt:row.receivedAt.toISOString() };
}
export async function receiveContentSupply(db: PrismaClient, request: Request, env: NodeJS.ProcessEnv = process.env) {
  let enterpriseId: string | undefined;
  try {
    const mappings = intakeMappings(env);
    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== ARSENAL_PATH || url.search || !["localhost","127.0.0.1","[::1]"].includes(url.hostname)) throw new IntakeError("REQUEST_TARGET_DENIED",403);
    const {raw,value} = await boundedJson(request);
    const source = value && typeof value === "object" ? (value as Record<string,unknown>).sourceTenantId : undefined;
    const mapping = mappings.find(m => m.sourceTenantId === source && m.enabled);
    if (!mapping) throw new IntakeError("SERVICE_AUTH_DENIED",401);
    const timestamp = request.headers.get("x-content-timestamp") || "", nonce = request.headers.get("x-content-nonce") || "";
    const suppliedHash = request.headers.get("x-content-body-sha256") || "", sig = request.headers.get("x-content-signature") || "";
    const hash = createHash("sha256").update(raw).digest("hex");
    if (!Number.isFinite(Date.parse(timestamp)) || Math.abs(Date.now()-Date.parse(timestamp)) > 60000 || !/^[a-zA-Z0-9_-]{32,100}$/.test(nonce) || suppliedHash !== hash || !/^[a-f0-9]{64}$/.test(sig)) throw new IntakeError("SERVICE_AUTH_DENIED",401);
    const expected = createHmac("sha256",mapping.secret).update(["POST",ARSENAL_PATH,timestamp,nonce,hash].join("\n")).digest();
    if (!timingSafeEqual(expected,Buffer.from(sig,"hex"))) throw new IntakeError("SERVICE_AUTH_DENIED",401);
    enterpriseId = mapping.enterpriseId;
    if (!await db.businessPack.findFirst({where:{id:mapping.businessPackId,enterpriseId,enabled:true}})) throw new IntakeError("MAPPING_UNAVAILABLE",403);
    // Consume nonce independently of business validation so failed signed requests cannot replay.
    await db.contentSupplyNonce.deleteMany({where:{sourceTenantId:mapping.sourceTenantId,enterpriseId,expiresAt:{lt:new Date()}}});
    try { await db.contentSupplyNonce.create({data:{enterpriseId,sourceTenantId:mapping.sourceTenantId,nonceHash:createHash("sha256").update(nonce).digest("hex"),expiresAt:new Date(Date.now()+120000)}}); }
    catch(error) { if ((error as {code?:string}).code === "P2002") throw new IntakeError("NONCE_REPLAY",409); throw error; }
    const p = validateArsenalEnvelope(value), identity = assetIdentity(p);
    return await db.$transaction(async tx => {
      // Transaction-owned lock serializes both new versions and lifecycle events.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${p.sourceTenantId+":"+p.assetId}, 0))`;
      const scope = {enterpriseId:mapping.enterpriseId,businessPackId:mapping.businessPackId,sourceTenantId:p.sourceTenantId};
      const previousKey = await tx.contentSupplyDelivery.findFirst({where:{...scope,OR:[{deliveryId:p.deliveryId},{idempotencyKey:p.idempotencyKey}]}});
      if (previousKey) { if (previousKey.checksum !== p.checksum) throw new IntakeError("IDEMPOTENCY_CONFLICT",409); return receipt(previousKey); }
      const previousEvent = await tx.contentSupplyDelivery.findFirst({where:{...scope,sourceAssetId:p.assetId,sourceVersion:p.assetVersion,eventType:p.eventType}});
      if (previousEvent) { if (previousEvent.contentIdentity !== identity) throw new IntakeError("VERSION_CONTENT_CONFLICT",409); return receipt(previousEvent); }
      const latest = await tx.contentSupplyDelivery.findFirst({where:{...scope,sourceAssetId:p.assetId},orderBy:{sourceVersion:"desc"}});
      const active = ["ASSET_APPROVED","ASSET_UPDATED"].includes(p.eventType);
      if (active && latest && latest.sourceVersion > p.assetVersion) throw new IntakeError("STALE_ASSET_VERSION",409);
      const sameVersion = await tx.contentSupplyDelivery.findMany({where:{...scope,sourceAssetId:p.assetId,sourceVersion:p.assetVersion}});
      if (sameVersion.some(d => d.contentIdentity !== identity)) throw new IntakeError("VERSION_CONTENT_CONFLICT",409);
      if (active && sameVersion.some(d => d.status !== "ACCEPTED")) throw new IntakeError("ASSET_TERMINAL",409);
      let item = await tx.arsenalItem.findFirst({where:{...scope,sourceAssetId:p.assetId,sourceVersion:p.assetVersion}});
      if (active && !item) {
        await tx.arsenalItem.updateMany({where:{...scope,sourceAssetId:p.assetId,sourceVersion:{lt:p.assetVersion},sourceState:"ACTIVE"},data:{status:"disabled",sourceState:"SUPERSEDED"}});
        item = await tx.arsenalItem.create({data:{...scope,sourceAssetId:p.assetId,sourceVersion:p.assetVersion,title:p.title,category:p.assetType,description:p.summary,script:p.body,
          contentJson:"{}",status:"draft",sourceChecksum:p.checksum,sourceIdentity:identity,sourceEnvelope:p as unknown as Prisma.InputJsonValue,
          sourceState:"ACTIVE",sourceValidFrom:new Date(p.validFrom),sourceExpiresAt:new Date(p.expiresAt)}});
      }
      const status = p.eventType === "ASSET_WITHDRAWN" ? "WITHDRAWN" : p.eventType === "ASSET_EXPIRED" ? "EXPIRED" : "ACCEPTED";
      if (!active) await tx.arsenalItem.updateMany({where:{...scope,sourceAssetId:p.assetId,sourceVersion:{lte:p.assetVersion},sourceState:"ACTIVE"},data:{status:"disabled",sourceState:status}});
      const result = await tx.contentSupplyDelivery.create({data:{...scope,sourceAssetId:p.assetId,sourceVersion:p.assetVersion,deliveryId:p.deliveryId,idempotencyKey:p.idempotencyKey,eventType:p.eventType,checksum:p.checksum,contentIdentity:identity,arsenalId:item?.id,status}});
      await tx.contentSupplyAudit.create({data:{enterpriseId,arsenalId:item?.id,action:p.eventType}});
      return receipt(result);
    }, {maxWait:5000,timeout:10000});
  } catch(error) {
    const safe = error instanceof IntakeError ? error : new IntakeError("INTAKE_UNAVAILABLE",503);
    await db.contentSupplyAudit.create({data:{enterpriseId,action:safe.code}});
    throw safe;
  }
}
