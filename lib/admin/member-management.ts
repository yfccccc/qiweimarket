import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashUserPassword } from "@/lib/auth/production-credentials";

export class LastActiveEnterpriseAdministratorError extends Error {
  constructor() {
    super("必须保留至少一名已启用的企业管理员");
    this.name = "LastActiveEnterpriseAdministratorError";
  }
}

export async function createEnterpriseMember(input: {
  enterpriseId: string;
  name: string;
  email: string;
  role: "admin" | "sales";
  password: string;
}) {
  const passwordHash = await hashUserPassword(input.password);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtextextended(${`marketclaw:account-email:${input.email}`}, 0))`;
        const [enterpriseUser, platformAdministrator] = await Promise.all([
          tx.user.findUnique({ where: { email: input.email }, select: { id: true } }),
          tx.platformAdmin.findUnique({ where: { email: input.email }, select: { id: true } })
        ]);
        if (enterpriseUser || platformAdministrator) throw new Error("ACCOUNT_EMAIL_ALREADY_EXISTS");
        return tx.user.create({
          data: { enterpriseId: input.enterpriseId, name: input.name, email: input.email, role: input.role, passwordHash, enabled: true },
          select: { id: true, name: true, email: true, role: true, enabled: true }
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error("MEMBER_CREATE_RETRY_EXHAUSTED");
}

export async function updateEnterpriseMember(input: {
  enterpriseId: string;
  memberId: string;
  role: "admin" | "sales";
  enabled: boolean;
}) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtextextended(${input.enterpriseId}, 0))`;
        const member = await tx.user.findFirst({
          where: { id: input.memberId, enterpriseId: input.enterpriseId },
          select: { id: true, role: true, enabled: true }
        });
        if (!member) return null;
        const removesActiveAdministrator = member.role === "admin" && member.enabled && (input.role !== "admin" || !input.enabled);
        if (removesActiveAdministrator) {
          const activeAdministratorCount = await tx.user.count({
            where: { enterpriseId: input.enterpriseId, role: "admin", enabled: true }
          });
          if (activeAdministratorCount <= 1) throw new LastActiveEnterpriseAdministratorError();
        }
        return tx.user.update({
          where: { id: member.id },
          data: { role: input.role, enabled: input.enabled },
          select: { id: true, name: true, email: true, role: true, enabled: true }
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error("MEMBER_UPDATE_RETRY_EXHAUSTED");
}
