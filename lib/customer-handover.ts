import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SalesFlowError } from "@/lib/sales/api-error";

export type AssignmentActor = { enterpriseId: string; userId: string; userName: string; role: string };
type Member = { id: string; name: string };
type AssignmentCustomer = { id: string; ownerUserId: string | null; assignmentVersion: number; owner: Member | null };

export function eligibleOwner(enterpriseId: string): Prisma.UserWhereInput {
  return { enterpriseId, enabled: true, role: { in: ["admin", "sales"] },
    OR: [{ identityId: null }, { identity: { enabled: true, mustChangePassword: false } }] };
}

export function handoverEvent(enterpriseId: string, customer: AssignmentCustomer, admin: Member, owner: Member, requestId: string, note = "") {
  return {
    enterpriseId, customerId: customer.id, requestId, version: customer.assignmentVersion + 1,
    fromUserId: customer.ownerUserId, fromName: customer.owner?.name || "待分配", toUserId: owner.id, toName: owner.name,
    actorUserId: admin.id, actorName: admin.name, note
  };
}

export async function readCustomerAssignment(actor: AssignmentActor, customerId: string, page = 1) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, enterpriseId: actor.enterpriseId, businessPack: { enabled: true } },
    select: { owner: { select: { id: true, name: true, enabled: true } }, assignmentVersion: true,
      createdBy: { select: { id: true, name: true } }, createdAt: true }
  });
  if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不可访问");
  const members = actor.role === "admin" ? await prisma.user.findMany({
    where: eligibleOwner(actor.enterpriseId),
    select: { id: true, name: true }, orderBy: { name: "asc" }
  }) : [];
  const where = { customerId, enterpriseId: actor.enterpriseId };
  const [events, total] = await prisma.$transaction([
    prisma.customerHandover.findMany({ where, orderBy: { version: "desc" }, skip: (page - 1) * 10, take: 10 }),
    prisma.customerHandover.count({ where })
  ]);
  return { ...customer, members, canAssign: actor.role === "admin", events, total, page };
}

export async function assignCustomer(actor: AssignmentActor, customerId: string, body: unknown) {
  if (actor.role !== "admin") throw new SalesFlowError("MEMBER_FORBIDDEN", 403, "仅企业管理员可分配客户");
  const input = body as { ownerUserId?: string; expectedVersion?: number; requestId?: string; note?: string } | null;
  if (!input || typeof input.ownerUserId !== "string" || input.ownerUserId.length > 128 ||
      !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion! < 0 ||
      typeof input.requestId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(input.requestId) ||
      (input.note !== undefined && (typeof input.note !== "string" || input.note.length > 1000))) {
    throw new SalesFlowError("INVALID_INPUT", 400, "交接内容无效，请刷新后重试");
  }
  return prisma.$transaction(async tx => {
    // Serialize retries and competing administrators on this customer only.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`customer-assignment:${customerId}`}, 0))`;
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "enterpriseId" = ${actor.enterpriseId} AND "id" IN (${actor.userId}, ${input.ownerUserId}) ORDER BY "id" FOR SHARE`;
    const admin = await tx.user.findFirst({ where: { id: actor.userId, enterpriseId: actor.enterpriseId, enabled: true, role: "admin" } });
    if (!admin) throw new SalesFlowError("MEMBER_FORBIDDEN", 403, "管理员权限已变化，请重新登录");
    await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "enterpriseId" = ${actor.enterpriseId} AND "id" = ${customerId} FOR UPDATE`;
    const customer = await tx.customer.findFirst({ where: { id: customerId, enterpriseId: actor.enterpriseId, businessPack: { enabled: true } }, include: { owner: true } });
    if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不可访问");
    const prior = await tx.customerHandover.findUnique({ where: { customerId_requestId: { customerId, requestId: input.requestId! } } });
    if (prior) {
      if (prior.actorUserId !== actor.userId || prior.toUserId !== input.ownerUserId || prior.version !== input.expectedVersion! + 1 || prior.note !== (input.note || "").trim()) {
        throw new SalesFlowError("ASSIGNMENT_CONFLICT", 409, "重复请求内容不一致，请刷新");
      }
      return prior;
    }
    if (customer.assignmentVersion !== input.expectedVersion) throw new SalesFlowError("ASSIGNMENT_CONFLICT", 409, "负责人已被调整，请刷新后重新确认");
    const owner = await tx.user.findFirst({ where: { ...eligibleOwner(actor.enterpriseId), id: input.ownerUserId } });
    if (!owner) throw new SalesFlowError("INVALID_OWNER", 400, "请选择本企业内有效的销售或管理员");
    if (owner.id === customer.ownerUserId) return { unchanged: true };
    const updated = await tx.customer.updateMany({ where: { id: customerId, enterpriseId: actor.enterpriseId, assignmentVersion: input.expectedVersion }, data: { ownerUserId: owner.id, assignmentVersion: { increment: 1 } } });
    if (updated.count !== 1) throw new SalesFlowError("ASSIGNMENT_CONFLICT", 409, "负责人已变化，请刷新");
    return tx.customerHandover.create({ data: handoverEvent(actor.enterpriseId, customer, admin, owner, input.requestId!, (input.note || "").trim()) });
  });
}
