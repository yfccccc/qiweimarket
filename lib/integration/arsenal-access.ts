import type { Prisma, PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { IntakeError, type ArsenalEnvelope } from "@/lib/integration/arsenal-envelope-v1";

export function assertSameOrigin(request: Request) {
  // Next may normalize request.url to its listening hostname. Compare the browser
  // origin with the actual Host authority; never trust forwarded-host headers.
  const origin = request.headers.get("origin"), host = request.headers.get("host");
  let parsed: URL;
  try { parsed = new URL(origin || ""); } catch { throw new IntakeError("ORIGIN_DENIED",403); }
  if (!host || parsed.origin !== origin || parsed.host !== host || parsed.protocol !== new URL(request.url).protocol)
    throw new IntakeError("ORIGIN_DENIED",403);
}

export function availableArsenalWhere(now = new Date()): Prisma.ArsenalItemWhereInput {
  return {status:"published",OR:[{sourceAssetId:null},{sourceState:"ACTIVE",reviewedAt:{not:null},sourceValidFrom:{lte:now},sourceExpiresAt:{gt:now},businessPack:{enabled:true}}]};
}

export async function rejectSuppliedSendRecord(db: PrismaClient, enterpriseId:string, businessPackId:string, ids:string[]) {
  // Check imported identity independently of active status: never silently discard a
  // withdrawn/draft ID and turn that request into an apparently successful send record.
  const imported=await db.arsenalItem.findFirst({where:{id:{in:ids},enterpriseId,businessPackId,sourceAssetId:{not:null}},select:{id:true}});
  if (imported) {
    await db.contentSupplyAudit.create({data:{enterpriseId,arsenalId:imported.id,action:"GENERIC_SEND_RECORD_DENIED"}});
    throw new IntakeError("SOURCE_ASSET_REQUIRES_HUMAN_COPY",403);
  }
}
type Identity = { enterpriseId:string; userId:string; role:string };
export async function listSuppliedArsenal(db: PrismaClient, identity: Identity) {
  const items = await db.arsenalItem.findMany({where:{enterpriseId:identity.enterpriseId,sourceAssetId:{not:null}},include:{businessPack:{select:{enabled:true}}},orderBy:[{sourceAssetId:"asc"},{sourceVersion:"desc"}],take:100});
  return {canReview:identity.role === "admin",items:items.map(item => ({
    id:item.id,title:item.title,status:!item.businessPack.enabled ? "disabled" : item.sourceExpiresAt && item.sourceExpiresAt.getTime() <= Date.now() ? "expired" : item.sourceState !== "ACTIVE" ? item.sourceState?.toLowerCase() : item.status,
    sourceAssetId:item.sourceAssetId,version:item.sourceVersion,checksum:item.sourceChecksum,expiresAt:item.sourceExpiresAt?.toISOString(),
    // A non-admin can inspect facts only after approval, never obtain a draft's content.
    envelope:identity.role === "admin" || (item.businessPack.enabled && item.status === "published" && item.sourceState === "ACTIVE" && item.sourceExpiresAt!.getTime()>Date.now() && item.sourceValidFrom!.getTime()<=Date.now()) ? item.sourceEnvelope : null
  }))};
}
export async function suppliedArsenalAction(db: PrismaClient, identity: Identity, input: unknown) {
  try {
    if (!["admin","sales"].includes(identity.role)) throw new IntakeError("ROLE_DENIED",403);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new IntakeError("INVALID_ACTION",400);
    const body = input as Record<string,unknown>;
    if (typeof body.id !== "string" || body.id.length>180 || !["REVIEW","PREPARE_COPY","CONFIRM_COPY"].includes(String(body.action)) || body.confirmed !== true) throw new IntakeError("HUMAN_CONFIRMATION_REQUIRED",400);
    return await db.$transaction(async tx => {
      const item = await tx.arsenalItem.findFirst({where:{id:body.id as string,enterpriseId:identity.enterpriseId,sourceAssetId:{not:null}}});
      if (!item) throw new IntakeError("ASSET_UNAVAILABLE",404);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${item.sourceTenantId+":"+item.sourceAssetId}, 0))`;
      const current = await tx.arsenalItem.findFirstOrThrow({where:{id:item.id,enterpriseId:identity.enterpriseId}});
      if (current.sourceState !== "ACTIVE" || !current.sourceExpiresAt || current.sourceExpiresAt.getTime() <= Date.now() || !current.sourceValidFrom || current.sourceValidFrom.getTime()>Date.now()
        || !await tx.businessPack.findFirst({where:{id:current.businessPackId,enterpriseId:identity.enterpriseId,enabled:true}})) throw new IntakeError("ASSET_UNAVAILABLE",409);
      const p = current.sourceEnvelope as unknown as ArsenalEnvelope;
      if (p.approvalStatus !== "APPROVED" || !p.allowedConsumers.includes("MARKETCLAW") || !p.allowedUsage.includes("MARKETCLAW_INTERNAL_SALES")) throw new IntakeError("USAGE_DENIED",403);
      if (body.action === "REVIEW") {
        if (identity.role !== "admin") throw new IntakeError("REVIEW_FORBIDDEN",403);
        if (current.status === "draft") {
          await tx.arsenalItem.update({where:{id:current.id},data:{status:"published",reviewedBy:identity.userId,reviewedAt:new Date()}});
          await tx.contentSupplyAudit.create({data:{enterpriseId:identity.enterpriseId,actorId:identity.userId,arsenalId:item.id,action:"HUMAN_REVIEW_APPROVED"}});
        }
        return {status:"AVAILABLE"};
      }
      if (current.status !== "published" || !current.reviewedAt) throw new IntakeError("DRAFT_NOT_USABLE",409);
      if (body.action === "PREPARE_COPY") {
        const operationId = randomUUID();
        await tx.contentSupplyAudit.create({data:{enterpriseId:identity.enterpriseId,actorId:identity.userId,arsenalId:item.id,action:"COPY_AUTHORIZED_NOT_USED",operationId}});
        return {operationId,body:p.body,status:"AWAITING_CLIPBOARD"};
      }
      if (typeof body.operationId !== "string" || body.operationId.length > 60) throw new IntakeError("COPY_OPERATION_REQUIRED",400);
      const authorization = await tx.contentSupplyAudit.findFirst({where:{enterpriseId:identity.enterpriseId,actorId:identity.userId,arsenalId:item.id,operationId:body.operationId,action:"COPY_AUTHORIZED_NOT_USED",createdAt:{gt:new Date(Date.now()-60000)}}});
      if (!authorization) throw new IntakeError("COPY_AUTHORIZATION_EXPIRED",403);
      const operationId = "copied:"+body.operationId;
      await tx.contentSupplyAudit.upsert({where:{operationId},create:{enterpriseId:identity.enterpriseId,actorId:identity.userId,arsenalId:item.id,action:"HUMAN_CONFIRMED_CLIPBOARD_COPY_NOT_SENT",operationId},update:{}});
      return {status:"COPIED_NOT_SENT"};
    },{maxWait:5000,timeout:10000});
  } catch(error) {
    await db.contentSupplyAudit.create({data:{enterpriseId:identity.enterpriseId,actorId:identity.userId,action:error instanceof IntakeError ? error.code : "ACTION_FAILED"}});
    throw error;
  }
}
