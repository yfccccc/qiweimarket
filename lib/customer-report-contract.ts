import type { Prisma } from "@prisma/client";
import { SalesFlowError } from "@/lib/sales/api-error";

import { DAY_MS, METRICS, type Metric } from "@/lib/customer-report-display";
export * from "@/lib/customer-report-display";
export type ReportActor = { enterpriseId: string; userId: string | null; role: string; identityId?: string | null; identitySource?: string; impersonationId?: string };
export type ReportFilters = { q: string; owner: string; stage: string; from: string; to: string; operator: string; status: string; page: number; reviewRecords?: boolean };
export function shanghaiDay(now: Date) {
  const start = new Date(Math.floor((now.getTime() + 8 * 3_600_000) / DAY_MS) * DAY_MS - 8 * 3_600_000);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}
function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new SalesFlowError("INVALID_DATE", 400, "日期格式应为年-月-日");
  const utc = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(+utc) || utc.toISOString().slice(0, 10) !== value) throw new SalesFlowError("INVALID_DATE", 400, "日期不存在");
  return new Date(+utc - 8 * 3_600_000);
}
export function dateRange(from: string, to: string) {
  const gte = from ? date(from) : undefined, lt = to ? new Date(+date(to) + DAY_MS) : undefined;
  if (gte && lt && +gte >= +lt) throw new SalesFlowError("INVALID_DATE", 400, "开始日期不能晚于结束日期");
  return { ...(gte ? { gte } : {}), ...(lt ? { lt } : {}) };
}
export function reportFilters(params: URLSearchParams): ReportFilters {
  const get = (key: string) => (params.get(key) || "").trim().slice(0, 200);
  const result = { q: get("q"), owner: get("owner"), stage: get("stage"), from: get("from"), to: get("to"), operator: get("operator"), status: get("status"), page: Math.max(1, Math.min(100000, Math.floor(Number(get("page")) || 1))) };
  dateRange(result.from, result.to);
  if (result.status && !["all", "attention", ...METRICS.map(([key]) => key)].includes(result.status)) throw new SalesFlowError("INVALID_FILTER", 400, "跟进状态无效");
  return params.get("review") === "1" ? { ...result, reviewRecords: true } : result;
}

export function legacyFollowupReviewWhere(): Prisma.BattleRecordWhereInput {
  return { AND: [
    { NOT: { analysisJson: { contains: '"actualContactConfirmed":true' } } },
    { OR: [
      { actionTaken: { in: ["", "销售确认跟进信息"] } },
      { AND: [
        { actionTaken: "手工记录客户跟进" },
        { originalCommunication: { contains: "AI判断" } },
        { originalCommunication: { contains: "建议回复" } }
      ] },
      ...["准备回复", "待回复", "拟回复", "仅整理", "AI判断", "建议回复", "准备发送"].map(prefix => ({ actionTaken: { startsWith: prefix } }))
    ] }
  ] };
}

// Existing recorded actions are the evidence. Drafts, generated/copied replies and
// explicitly marked fixtures are not customer contact. Do not infer facts from AI text.
export function formalRecordWhere(now = new Date()): Prisma.BattleRecordWhereInput {
  return { createdAt: { lte: now }, AND: [
    { actionTaken: { not: "" } },
    { NOT: legacyFollowupReviewWhere() },
    { NOT: { OR: [
      ...["已生成建议", "已复制回复", "已复制建议", "模拟记录", "测试记录", "诊断记录"].map(prefix => ({ actionTaken: { startsWith: prefix } })),
      { actionTaken: { contains: "|analysis-session:" } },
      ...["\"synthetic\":true", "\"synthetic\": true", "\"mock\":true", "\"mock\": true", "\"mode\":\"mock\"", "\"mode\": \"mock\""].map(marker => ({ analysisJson: { contains: marker } }))
    ] } },
    { OR: [{ followupDraft: { is: null } }, { followupDraft: { is: { status: "confirmed" } } }] }
  ] };
}
export function customerReportWhere(actor: ReportActor, filters: ReportFilters, ownedOnly = true): Prisma.CustomerWhereInput {
  if (!["admin", "sales"].includes(actor.role) || !actor.enterpriseId || (actor.role === "sales" && !actor.userId)) throw new SalesFlowError("MEMBER_FORBIDDEN", 403, "当前成员无访问权限");
  return { enterpriseId: actor.enterpriseId, businessPack: { enterpriseId: actor.enterpriseId, enabled: true }, AND: [
    { OR: [{ source: null }, { NOT: { OR: ["internal_acceptance", "synthetic", "diagnostic", "mock", "test_fixture"].map(prefix => ({ source: { startsWith: prefix } })) } }] },
    ...(actor.role === "sales" && ownedOnly ? [{ ownerUserId: actor.userId }] : []),
    ...(filters.owner ? [{ ownerUserId: filters.owner === "unassigned" ? null : filters.owner }] : []),
    ...(filters.q ? [{ name: { contains: filters.q, mode: "insensitive" as const } }] : []),
    ...(filters.stage ? [{ OR: [{ currentStageId: filters.stage }, { stage: filters.stage }] }] : [])
  ] };
}
export function metricConditions(now: Date): Record<Metric, Prisma.CustomerWhereInput> {
  const day = shanghaiDay(now), official = formalRecordWhere(now), cutoff = new Date(+now - 7 * DAY_MS);
  return {
    due: { nextFollowUpAt: { gte: day.start, lt: day.end } },
    overdue: { nextFollowUpAt: { lt: day.start } },
    completed: { records: { some: { AND: [official, { createdAt: { gte: day.start, lt: day.end } }] } } },
    never: { records: { none: official } },
    stale: { AND: [{ records: { some: official } }, { records: { none: { AND: [official, { createdAt: { gte: cutoff } }] } } }] },
    unplanned: { nextFollowUpAt: null }, unassigned: { ownerUserId: null }
  };
}
