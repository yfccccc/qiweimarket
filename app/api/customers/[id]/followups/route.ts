import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { createManualFollowup, parseManualFollowupInput } from "@/lib/customer-operations";
import { salesError, SalesFlowError } from "@/lib/sales/api-error";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApplicationIdentity();
    const { id } = await context.params;
    const customer = await prisma.customer.findFirst({ where: { id, enterpriseId: identity.enterpriseId, businessPack: { enabled: true } }, select: { id: true } });
    if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不可访问");
    const params = new URL(request.url).searchParams;
    const page = Math.max(1, Math.min(100000, Math.floor(Number(params.get("page")) || 1)));
    const q = (params.get("q") || "").trim().slice(0, 200);
    const where = { customerId: id, customer: { enterpriseId: identity.enterpriseId }, NOT: { OR: [{ actionTaken: { startsWith: "已生成建议" } }, { actionTaken: { contains: "|analysis-session:" } }] },
      ...(q ? { OR: [{ originalCommunication: { contains: q } }, { operator: { contains: q } }, { actionTaken: { contains: q } }] } : {}) };
    const [records, total] = await prisma.$transaction([
      prisma.battleRecord.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 20, take: 20,
        select: { id: true, operator: true, operatorUserId: true, originalCommunication: true, actionTaken: true, nextAction: true, followUpAt: true, createdAt: true, analysisJson: true, arsenalIdsJson: true, finalReply: true } }),
      prisma.battleRecord.count({ where })
    ]);
    const parsed = records.map(({ analysisJson, arsenalIdsJson, ...record }) => {
      let details: { summary?: string; result?: string; pendingFacts?: string } = {}, weaponIds: string[] = [];
      try { details = JSON.parse(analysisJson).organizedFollowup || {}; } catch { /* legacy record without structured details */ }
      try { const ids = JSON.parse(arsenalIdsJson); if (Array.isArray(ids)) weaponIds = ids.filter(id => typeof id === "string"); } catch { /* legacy empty materials */ }
      return { ...record, summary: typeof details.summary === "string" ? details.summary : "", result: typeof details.result === "string" ? details.result : "", pendingFacts: typeof details.pendingFacts === "string" ? details.pendingFacts : "", weaponIds };
    });
    const weapons = await prisma.arsenalItem.findMany({ where: { enterpriseId: identity.enterpriseId, id: { in: Array.from(new Set(parsed.flatMap(record => record.weaponIds))) } }, select: { id: true, title: true } });
    return NextResponse.json({ records: parsed.map(({ weaponIds, ...record }) => ({ ...record, usedWeapons: weaponIds.map(id => weapons.find(weapon => weapon.id === id)).filter(Boolean) })), total, page, pageSize: 20 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return salesError(error); }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApplicationIdentity();
    const { id } = await context.params;
    if (!id || id.length > 128) throw new SalesFlowError("INVALID_INPUT", 400, "客户标识无效");
    const body = await request.json().catch(() => null);
    const result = await createManualFollowup(identity, id, parseManualFollowupInput(body));
    return NextResponse.json(result, { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    return salesError(error);
  }
}
