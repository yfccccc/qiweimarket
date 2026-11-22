import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { eligibleOwner, handoverEvent, type AssignmentActor } from "@/lib/customer-handover";
import { customerReportWhere, reportFilters, REPORT_PAGE_SIZE } from "@/lib/customer-report-contract";
import { SalesFlowError } from "@/lib/sales/api-error";
import { customerStageFilter, customerStageLabel, customerStageOrder, customerStageSelect, effectiveCustomerStage, type CustomerStageOption } from "@/lib/customer-stage";

const MAX_CUSTOMERS = 1000;
const PREVIEW_LIFETIME_MS = 30 * 60 * 1000;
const MEMBER = { id: true, name: true } as const;
const ROW = {
  id: true, name: true, ownerUserId: true, assignmentVersion: true,
  owner: { select: { ...MEMBER, enabled: true } }, source: true, stage: true,
  currentStage: { select: customerStageSelect },
  tagAssignments: { select: { tag: { select: MEMBER } }, orderBy: { tag: { name: "asc" } } }
} satisfies Prisma.CustomerSelect;
type BatchCustomer = Prisma.CustomerGetPayload<{ select: typeof ROW }>;

function withEffectiveStage(row: BatchCustomer, stages: CustomerStageOption[]) {
  const currentStage = effectiveCustomerStage(row.currentStage, row.stage, stages);
  return { ...row, currentStage, stage: customerStageLabel(currentStage, row.stage) };
}

const ORDER = [{ name: "asc" }, { id: "asc" }] satisfies Prisma.CustomerOrderByWithRelationInput[];
const FILTER_KEYS = ["owner", "source", "tag", "stage"] as const;
const EMPTY_REPORT_FILTERS = reportFilters(new URLSearchParams());
type Filters = Partial<Record<(typeof FILTER_KEYS)[number], string>>;
type Selection = { filters: Filters } | { customerIds: string[] };
type Snapshot = { id: string; ownerUserId: string | null; assignmentVersion: number };
type Ticket = {
  enterpriseId: string;
  actorId: string;
  ownerUserId: string;
  requestId: string;
  expiresAt: number;
  selection: Selection;
  customers: Snapshot[];
};
type Conflict = { id: string; name?: string };

export class BatchHandoverConflict extends SalesFlowError {
  constructor(public readonly customers: Conflict[]) {
    super("ASSIGNMENT_CONFLICT", 409, "客户范围或负责人已变化，本批次未提交。请重新预览。");
  }
}

function invalid(message: string): never {
  throw new SalesFlowError("INVALID_INPUT", 400, message);
}

function requireAdmin(actor: AssignmentActor) {
  if (actor.role !== "admin") throw new SalesFlowError("MEMBER_FORBIDDEN", 403, "仅企业管理员可批量分配客户");
}

function fields(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) invalid("批量交接内容无效");
  return input as Record<string, unknown>;
}

function parseFilters(input: unknown): Filters {
  const filters = fields(input);
  if (Object.keys(filters).some(key => !FILTER_KEYS.some(allowed => allowed === key))) invalid("存在不支持的筛选条件");
  return Object.fromEntries(FILTER_KEYS.flatMap(key => {
    const value = filters[key];
    if (value === undefined || value === "") return [];
    if (typeof value !== "string" || value.length > 200 || value.includes("\0")) invalid("筛选条件无效");
    return [[key, value]];
  }));
}

function parseSelection(input: unknown): Selection {
  const selection = fields(input);
  if (Object.keys(selection).length !== 1) invalid("请选择客户或筛选范围");
  if ("filters" in selection) return { filters: parseFilters(selection.filters) };
  const ids = selection.customerIds;
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_CUSTOMERS ||
      ids.some(id => typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) || new Set(ids).size !== ids.length) {
    invalid(`请选择 1 至 ${MAX_CUSTOMERS} 位不同的客户`);
  }
  return { customerIds: ids };
}

function scope(actor: AssignmentActor, selection: Selection, stages: CustomerStageOption[]): Prisma.CustomerWhereInput {
  if ("customerIds" in selection) return { AND: [customerReportWhere(actor, EMPTY_REPORT_FILTERS), { id: { in: selection.customerIds } }] };
  const { owner, stage, source, tag } = selection.filters;
  return { AND: [
    customerReportWhere(actor, { ...EMPTY_REPORT_FILTERS, owner: owner ?? "" }),
    ...(stage ? [customerStageFilter(stage, stages)] : []),
    ...(source === "missing" ? [{ OR: [{ source: null }, { source: "" }] }] : source ? [{ source }] : []),
    ...(tag ? [{ tagAssignments: { some: { enterpriseId: actor.enterpriseId, tagId: tag } } }] : [])
  ] };
}

function tokenSignature(payload: string) {
  const secret = process.env.MARKETCLAW_SESSION_SECRET?.trim() ?? "";
  if (secret.length < 32) throw new SalesFlowError("PREVIEW_UNAVAILABLE", 503, "交接预览暂不可用");
  return createHmac("sha256", secret).update("marketclaw:customer-batch-handover:v1:").update(payload).digest();
}

function readTicket(actor: AssignmentActor, token: unknown): Ticket {
  if (typeof token !== "string" || token.length > 600_000 || !/^[\w-]+\.[\w-]{43}$/.test(token)) invalid("请先生成交接预览");
  const [payload, signature] = token.split(".");
  if (!timingSafeEqual(tokenSignature(payload), Buffer.from(signature, "base64url"))) invalid("交接预览无效，请重新预览");
  const ticket: Ticket = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (ticket.enterpriseId !== actor.enterpriseId || ticket.actorId !== actor.userId) invalid("交接预览不属于当前管理员");
  return ticket;
}

export async function listBatchCustomers(actor: AssignmentActor, query: URLSearchParams) {
  requireAdmin(actor);
  const filters = parseFilters(Object.fromEntries(FILTER_KEYS.map(key => [key, query.get(key) ?? ""])));
  const page = Math.max(1, Math.min(100000, Math.floor(Number(query.get("page")) || 1)));
  const { enterpriseId } = actor;
  const base = customerReportWhere(actor, EMPTY_REPORT_FILTERS);
  return prisma.$transaction(async tx => {
    const stages = await tx.stageOption.findMany({ where: { enterpriseId }, select: customerStageSelect, orderBy: customerStageOrder });
    const where = scope(actor, { filters }, stages);
    const [total, rows, owners, recipients, tags, legacyStages, sources] = await Promise.all([
      tx.customer.count({ where }),
      tx.customer.findMany({ where, select: ROW, orderBy: ORDER, skip: (page - 1) * REPORT_PAGE_SIZE, take: REPORT_PAGE_SIZE }),
      tx.user.findMany({ where: { enterpriseId, role: { in: ["sales", "admin"] } }, select: { ...MEMBER, enabled: true }, orderBy: { name: "asc" } }),
      tx.user.findMany({ where: eligibleOwner(enterpriseId), select: MEMBER, orderBy: { name: "asc" } }),
      tx.customerTag.findMany({ where: { enterpriseId }, select: MEMBER, orderBy: { name: "asc" } }),
      tx.customer.groupBy({ where: { AND: [base, { currentStageId: null }] }, by: ["stage"], orderBy: { stage: "asc" } }),
      tx.customer.groupBy({ where: base, by: ["source"], orderBy: { source: "asc" } })
    ]);
    return { total, rows: rows.map(row => withEffectiveStage(row, stages)), page, pageSize: REPORT_PAGE_SIZE, maxCustomers: MAX_CUSTOMERS, actorId: actor.userId, owners, recipients, tags,
      stages: [...stages.filter(stage => stage.enabled).map(stage => ({ id: stage.id, name: stage.label })), ...legacyStages.filter(row => row.stage && !effectiveCustomerStage(null, row.stage, stages)).map(({ stage }) => ({
        id: stage, name: customerStageLabel(null, stage)
      }))],
      sources: [...new Set(sources.map(row => row.source || "missing"))] };
  }, { isolationLevel: "RepeatableRead" });
}

export async function previewBatchHandover(actor: AssignmentActor, input: unknown) {
  requireAdmin(actor);
  const { ownerUserId, selection: rawSelection } = fields(input);
  if (typeof ownerUserId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(ownerUserId)) invalid("请选择接收负责人");
  const selection = parseSelection(rawSelection);
  const [owner, rows] = await prisma.$transaction(async tx => {
    const stages = await tx.stageOption.findMany({ where: { enterpriseId: actor.enterpriseId }, select: customerStageSelect, orderBy: customerStageOrder });
    const [owner, matched] = await Promise.all([
      tx.user.findFirst({ where: { ...eligibleOwner(actor.enterpriseId), id: ownerUserId }, select: MEMBER }),
      tx.customer.findMany({ where: scope(actor, selection, stages), select: ROW, orderBy: ORDER, take: MAX_CUSTOMERS + 1 })
    ]);
    return [owner, matched.map(row => withEffectiveStage(row, stages))] as const;
  }, { isolationLevel: "RepeatableRead" });
  if (!owner) throw new SalesFlowError("INVALID_OWNER", 400, "请选择本企业内有效的销售或管理员");
  if ("customerIds" in selection && rows.length !== selection.customerIds.length) {
    throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "部分客户不存在或不可访问，未生成预览");
  }
  if (!rows.length) invalid("当前范围没有客户");
  if (rows.length > MAX_CUSTOMERS) invalid(`单批最多 ${MAX_CUSTOMERS} 位客户，请缩小筛选范围`);
  const customers = rows.map(({ id, ownerUserId, assignmentVersion }) => ({ id, ownerUserId, assignmentVersion }));
  const count = customers.filter(customer => customer.ownerUserId !== owner.id).length;
  const ticket: Ticket = { enterpriseId: actor.enterpriseId, actorId: actor.userId, ownerUserId: owner.id, requestId: `batch:${randomUUID()}`,
    expiresAt: Date.now() + PREVIEW_LIFETIME_MS, selection, customers };
  const payload = Buffer.from(JSON.stringify(ticket)).toString("base64url");
  return { token: `${payload}.${tokenSignature(payload).toString("base64url")}`, owner, rows, count, unchanged: rows.length - count };
}

async function applyBatch(tx: Prisma.TransactionClient, actor: AssignmentActor, ticket: Ticket) {
  const { enterpriseId, userId } = actor;
  const { ownerUserId, requestId, customers } = ticket;
  const ids = customers.map(customer => customer.id);
  const changes = customers.filter(customer => customer.ownerUserId !== ownerUserId);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`customer-batch-handover:${enterpriseId}:${requestId}`}, 0))`;
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "enterpriseId" = ${enterpriseId} AND "id" IN (${userId}, ${ownerUserId}) ORDER BY "id" FOR SHARE`;
  await tx.$queryRaw`SELECT "UnifiedUser"."id" FROM "UnifiedUser" JOIN "User" ON "User"."identityId" = "UnifiedUser"."id"
    WHERE "User"."enterpriseId" = ${enterpriseId} AND "User"."id" IN (${userId}, ${ownerUserId})
    ORDER BY "UnifiedUser"."id" FOR SHARE OF "UnifiedUser"`;
  const admin = await tx.user.findFirst({ where: { ...eligibleOwner(enterpriseId), id: userId, role: "admin" }, select: MEMBER });
  if (!admin) throw new SalesFlowError("MEMBER_FORBIDDEN", 403, "管理员权限已变化，请重新登录");
  const prior = await tx.customerHandover.count({ where: { enterpriseId, requestId, customerId: { in: ids } } });
  if (prior === changes.length && prior > 0) return { count: prior, unchanged: ids.length - prior, alreadyApplied: true };
  if (prior) throw new BatchHandoverConflict([]);
  if (ticket.expiresAt <= Date.now()) throw new SalesFlowError("PREVIEW_EXPIRED", 409, "预览已过期，请重新预览");
  const owner = await tx.user.findFirst({ where: { ...eligibleOwner(enterpriseId), id: ownerUserId }, select: MEMBER });
  if (!owner) throw new SalesFlowError("INVALID_OWNER", 400, "接收负责人已不可用，请重新选择");
  // Match the single-customer writer: lock users before customers. Lock customers in stable order.
  await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "enterpriseId" = ${enterpriseId}
    AND "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
  const stages = await tx.stageOption.findMany({ where: { enterpriseId }, select: customerStageSelect, orderBy: customerStageOrder });
  const current = await tx.customer.findMany({
    where: scope(actor, ticket.selection, stages), orderBy: [{ id: "asc" }], take: MAX_CUSTOMERS + 1,
    select: { id: true, name: true, ownerUserId: true, assignmentVersion: true, owner: { select: MEMBER } }
  });
  const expected = new Map(customers.map(customer => [customer.id, customer]));
  const found = new Map(current.map(customer => [customer.id, customer]));
  const conflicts: Conflict[] = current.filter(customer => {
    const previous = expected.get(customer.id);
    return !previous || previous.ownerUserId !== customer.ownerUserId || previous.assignmentVersion !== customer.assignmentVersion;
  }).map(({ id, name }) => ({ id, name }));
  for (const id of ids) if (!found.has(id)) conflicts.push({ id });
  if (conflicts.length) throw new BatchHandoverConflict(conflicts);
  if (!changes.length) return { count: 0, unchanged: ids.length, alreadyApplied: false };
  const changeIds = changes.map(customer => customer.id);
  const updated = await tx.customer.updateMany({ where: { enterpriseId, id: { in: changeIds } },
    data: { ownerUserId, assignmentVersion: { increment: 1 } } });
  if (updated.count !== changes.length) throw new BatchHandoverConflict(changeIds.map(id => ({ id })));
  await tx.customerHandover.createMany({ data: changeIds.map(id => handoverEvent(enterpriseId, found.get(id)!, admin, owner, requestId)) });
  return { count: changes.length, unchanged: ids.length - changes.length, alreadyApplied: false };
}

export async function commitBatchHandover(actor: AssignmentActor, token: unknown) {
  requireAdmin(actor);
  const ticket = readTicket(actor, token);
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(tx => applyBatch(tx, actor, ticket), { isolationLevel: "Serializable", timeout: 15000 });
    } catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2034" || (error.code === "P2010" && ["40001", "40P01"].includes(String(error.meta?.code))));
      if (!retryable) throw error;
      // Re-read after a concurrent commit, so we can identify the changed customer(s).
      if (attempt >= 2) throw new SalesFlowError("ASSIGNMENT_BUSY", 409, "当前有并发交接，请重试提交");
    }
  }
}

export type BatchCustomerList = Awaited<ReturnType<typeof listBatchCustomers>>;
export type BatchCustomerPreview = Awaited<ReturnType<typeof previewBatchHandover>>;
