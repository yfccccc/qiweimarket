import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { customerStageFilter, customerStageLabel, customerStageOrder, customerStageSelect, effectiveCustomerStage } from "@/lib/customer-stage";
import { customerReportWhere, dateRange, formalRecordWhere, metricConditions, METRICS, REPORT_PAGE_SIZE, shanghaiDay, DAY_MS, type Metric, type ReportActor, type ReportFilters } from "@/lib/customer-report-contract";

export async function readCustomerDashboard(actor: ReportActor, filters: ReportFilters, now = new Date()) {
  const conditions = metricConditions(now);
  const status = filters.status || "attention";
  const selected = status === "all" ? {} : status === "attention" ? { OR: METRICS.filter(([key]) => key !== "completed").map(([key]) => conditions[key]) } : conditions[status as Metric];
  return prisma.$transaction(async tx => {
    const stages = await tx.stageOption.findMany({ where: { enterpriseId: actor.enterpriseId }, select: customerStageSelect, orderBy: customerStageOrder });
    const common: Prisma.CustomerWhereInput = { AND: [
      customerReportWhere(actor, { ...filters, stage: "" }),
      ...(filters.stage ? [customerStageFilter(filters.stage, stages)] : []),
      ...(filters.from || filters.to ? [{ nextFollowUpAt: dateRange(filters.from, filters.to) }] : [])
    ] };
    const where: Prisma.CustomerWhereInput = { AND: [common, selected] };
    // Database aggregation over the full authorized customer set, never a sampled list.
    const aggregate = (condition: Prisma.CustomerWhereInput) => tx.customer.groupBy({ by: ["ownerUserId"], where: { AND: [common, condition] }, _count: { _all: true } });
    const selection = { id: true, name: true, businessPackId: true, ownerUserId: true, stage: true, nextAction: true, nextFollowUpAt: true,
          owner: { select: { name: true, enabled: true } }, currentStage: { select: customerStageSelect },
          records: { where: formalRecordWhere(now), orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { createdAt: true } }
        } satisfies Prisma.CustomerSelect;
    async function customerPage() {
      const offset = (filters.page - 1) * REPORT_PAGE_SIZE;
      const unassigned = await tx.customer.count({ where: { AND: [where, { ownerUserId: null }] } });
      const firstCount = Math.min(REPORT_PAGE_SIZE, Math.max(0, unassigned - offset));
      const orderBy: Prisma.CustomerOrderByWithRelationInput[] = [{ nextFollowUpAt: { sort: "asc", nulls: "last" } }, { id: "asc" }];
      const first = firstCount ? await tx.customer.findMany({ where: { AND: [where, { ownerUserId: null }] }, skip: offset, take: firstCount, orderBy, select: selection }) : [];
      const rest = firstCount < REPORT_PAGE_SIZE ? await tx.customer.findMany({ where: { AND: [where, { ownerUserId: { not: null } }] }, skip: Math.max(0, offset - unassigned), take: REPORT_PAGE_SIZE - firstCount, orderBy, select: selection }) : [];
      return [...first, ...rest];
    }
    const [all, groups, customers, total, members, actualFollowups] = await Promise.all([
      aggregate({}), Promise.all(METRICS.map(([key]) => aggregate(conditions[key]))),
      customerPage(),
      tx.customer.count({ where }),
      tx.user.findMany({ where: { enterpriseId: actor.enterpriseId, ...(actor.role === "sales" ? { id: actor.userId! } : { role: { in: ["admin", "sales"] } }) }, select: { id: true, name: true, enabled: true, role: true }, orderBy: { name: "asc" } }),
      actor.role === "admin" ? tx.battleRecord.groupBy({ by: ["operatorUserId", "customerId"], where: { AND: [formalRecordWhere(now), { customer: common }, { createdAt: { gte: shanghaiDay(now).start, lt: shanghaiDay(now).end } }] } }) : Promise.resolve([])
    ]);
    const metrics = Object.fromEntries(METRICS.map(([key], index) => [key, groups[index].reduce((sum, group) => sum + group._count._all, 0)])) as Record<Metric, number>;
    const team = actor.role === "admin" ? members.map(member => ({ ...member, total: all.find(group => group.ownerUserId === member.id)?._count._all || 0,
      ...(Object.fromEntries(METRICS.map(([key], index) => [key, groups[index].find(group => group.ownerUserId === member.id)?._count._all || 0])) as Record<Metric, number>), completed: actualFollowups.filter(record => record.operatorUserId === member.id).length })) : [];
    const day = shanghaiDay(now);
    return { generatedAt: now.toISOString(), metrics, team, members, stages: stages.filter(stage => stage.enabled), total, page: filters.page, pageSize: REPORT_PAGE_SIZE,
      customers: customers.map(customer => {
        const last = customer.records[0]?.createdAt ?? null, due = customer.nextFollowUpAt;
        const reasons = [!customer.ownerUserId ? "未分配负责人" : "", due && due < day.start ? "跟进计划已逾期" : "", due && due >= day.start && due < day.end ? "今天有跟进计划" : "", !last ? "从未正式跟进" : +last < +now - 7 * DAY_MS ? "超过7天未正式跟进" : "", !due ? "未安排下次跟进" : ""];
        return { id: customer.id, businessPackId: customer.businessPackId, name: customer.name, owner: customer.owner?.name ?? "", ownerEnabled: customer.owner?.enabled ?? null,
          stage: customerStageLabel(effectiveCustomerStage(customer.currentStage, customer.stage, stages), customer.stage), lastFollowUpAt: last?.toISOString() ?? null, nextFollowUpAt: due?.toISOString() ?? null,
          overdueDays: due && due < day.start ? Math.round((+day.start - +shanghaiDay(due).start) / DAY_MS) : 0,
          nextAction: customer.nextAction, reason: reasons.filter(Boolean).join("；") || "按计划持续经营" };
      }) };
  }, { isolationLevel: "RepeatableRead", timeout: 15000 });
}
export type CustomerDashboardData = Awaited<ReturnType<typeof readCustomerDashboard>>;
