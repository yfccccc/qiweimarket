import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { customerReportWhere, dateRange, formalRecordWhere, REPORT_PAGE_SIZE, EXPORT_LIMIT, type ReportActor, type ReportFilters } from "@/lib/customer-report-contract";
import { SalesFlowError } from "@/lib/sales/api-error";

export function followupWhere(actor: ReportActor, filters: ReportFilters, customerId?: string, exportAll = false): Prisma.BattleRecordWhereInput {
  // Preserve the historical enterprise-shared customer history. New sales exports
  // are deliberately limited to current ownership; administrator scopes are unchanged.
  const customer = customerReportWhere(actor, customerId ? { ...filters, q: "" } : filters, exportAll || !customerId);
  return { AND: [formalRecordWhere(), { customer }, { businessPack: { enterpriseId: actor.enterpriseId } },
    ...(customerId ? [{ customerId }] : []),
    ...(filters.from || filters.to ? [{ createdAt: dateRange(filters.from, filters.to) }] : []),
    ...(filters.operator ? [{ operator: { contains: filters.operator, mode: "insensitive" as const } }] : []),
    ...(customerId && filters.q ? [{ OR: [{ originalCommunication: { contains: filters.q } }, { operator: { contains: filters.q } }, { actionTaken: { contains: filters.q } }] }] : [])
  ] };
}
export function parseRecordDetails(analysis: string, arsenal: string) {
  let details: Record<string, unknown> = {}, weaponIds: string[] = [];
  try { const value = JSON.parse(analysis)?.organizedFollowup; if (value && typeof value === "object" && !Array.isArray(value)) details = value; } catch { /* preserve unstructured legacy originals */ }
  try { const ids = JSON.parse(arsenal); if (Array.isArray(ids)) weaponIds = ids.filter((id): id is string => typeof id === "string"); } catch { /* no fabricated materials */ }
  return { summary: typeof details.summary === "string" ? details.summary : "", result: typeof details.result === "string" ? details.result : "", pendingFacts: typeof details.pendingFacts === "string" ? details.pendingFacts : "", weaponIds };
}
export async function readFollowupReport(actor: ReportActor, filters: ReportFilters, customerId?: string, exportAll = false) {
  const where = followupWhere(actor, filters, customerId, exportAll);
  return prisma.$transaction(async tx => {
    if (customerId) {
      const customer = await tx.customer.findFirst({ where: { AND: [{ id: customerId }, customerReportWhere(actor, { ...filters, q: "", owner: "", stage: "" }, exportAll)] }, select: { id: true } });
      if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或无权访问此客户记录");
    }
    const total = await tx.battleRecord.count({ where });
    if (exportAll && total > EXPORT_LIMIT) throw new SalesFlowError("EXPORT_LIMIT", 422, `单次最多导出 ${EXPORT_LIMIT} 条记录；当前 ${total} 条，请缩小日期或客户范围后分批导出。`);
    const records = await tx.battleRecord.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: exportAll ? 0 : (filters.page - 1) * REPORT_PAGE_SIZE, take: exportAll ? EXPORT_LIMIT : REPORT_PAGE_SIZE,
      select: { id: true, operator: true, operatorUserId: true, originalCommunication: true, analysisJson: true, actionTaken: true, nextAction: true, finalReply: true, followUpAt: true, createdAt: true, arsenalIdsJson: true,
        customer: { select: { id: true, name: true, businessPackId: true, stage: true, currentStage: { select: { label: true } }, owner: { select: { name: true } } } } }
    });
    const parsed = records.map(({ analysisJson, arsenalIdsJson, ...row }) => ({ ...row, ...parseRecordDetails(analysisJson, arsenalIdsJson) }));
    const weapons = await tx.arsenalItem.findMany({ where: { enterpriseId: actor.enterpriseId, id: { in: [...new Set(parsed.flatMap(row => row.weaponIds))] } }, select: { id: true, title: true, businessPackId: true } });
    return { records: parsed.map(({ weaponIds, ...row }) => ({ ...row, usedWeapons: weaponIds.map(id => weapons.find(item => item.id === id && item.businessPackId === row.customer.businessPackId)).filter((item): item is typeof weapons[number] => Boolean(item)) })), total, page: exportAll ? 1 : filters.page, pageSize: REPORT_PAGE_SIZE };
  }, { isolationLevel: "RepeatableRead", timeout: 15000 });
}
export type FollowupReportData = Awaited<ReturnType<typeof readFollowupReport>>;
