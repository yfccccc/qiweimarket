import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashUserPassword } from "@/lib/auth/production-credentials";
import { generateTemporaryCredential, normalizeAccountEmail, temporaryCredentialExpiry } from "@/lib/auth/account-security";

export class LastActiveEnterpriseAdministratorError extends Error {
  constructor() {
    super("必须保留至少一名已启用的企业管理员");
    this.name = "LastActiveEnterpriseAdministratorError";
  }
}

export async function createEnterpriseMember(input: {
  enterpriseId: string;
  actorIdentityId: string | null;
  name: string;
  email: string;
  role: "admin" | "sales";
}) {
  const email = normalizeAccountEmail(input.email);
  const temporaryCredential = generateTemporaryCredential();
  const passwordHash = await hashUserPassword(temporaryCredential);
  const expiresAt = temporaryCredentialExpiry();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtextextended(${`marketclaw:account-email:${email}`}, 0))`;
        const existingIdentity = await tx.unifiedUser.findUnique({ where: { email }, select: { id: true } });
        if (existingIdentity) throw new Error("ACCOUNT_EMAIL_ALREADY_EXISTS");
        const identity = await tx.unifiedUser.create({
          data: { email, name: input.name, passwordHash, enabled: true, mustChangePassword: true, temporaryCredentialExpiresAt: expiresAt }
        });
        const member = await tx.user.create({
          data: { identityId: identity.id, enterpriseId: input.enterpriseId, name: input.name, email, role: input.role, passwordHash, enabled: true },
          select: { id: true, name: true, email: true, role: true, enabled: true }
        });
        await tx.accountAuditEvent.create({ data: { actorIdentityId: input.actorIdentityId, targetIdentityId: identity.id, enterpriseId: input.enterpriseId, action: "ACCOUNT_CREATED", outcome: "SUCCESS", metadata: { role: input.role } } });
        return { member, temporaryCredential, temporaryCredentialExpiresAt: expiresAt };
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
  actorIdentityId: string | null;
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
          select: { id: true, identityId: true, role: true, enabled: true }
        });
        if (!member) return null;
        const removesActiveAdministrator = member.role === "admin" && member.enabled && (input.role !== "admin" || !input.enabled);
        if (removesActiveAdministrator) {
          const activeAdministratorCount = await tx.user.count({
            where: { enterpriseId: input.enterpriseId, role: "admin", enabled: true }
          });
          if (activeAdministratorCount <= 1) throw new LastActiveEnterpriseAdministratorError();
        }
        const updated = await tx.user.update({
          where: { id: member.id },
          data: { role: input.role, enabled: input.enabled },
          select: { id: true, name: true, email: true, role: true, enabled: true }
        });
        if (member.identityId) {
          await tx.unifiedUser.update({ where: { id: member.identityId }, data: { enabled: input.enabled, authVersion: { increment: 1 } } });
          await tx.accountAuditEvent.create({ data: {
            actorIdentityId: input.actorIdentityId,
            targetIdentityId: member.identityId,
            enterpriseId: input.enterpriseId,
            action: member.enabled !== input.enabled ? (input.enabled ? "ACCOUNT_RESTORED" : "ACCOUNT_DISABLED") : "ROLE_CHANGED",
            outcome: "SUCCESS",
            metadata: { previousRole: member.role, role: input.role }
          } });
        }
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error("MEMBER_UPDATE_RETRY_EXHAUSTED");
}

export async function resetEnterpriseMemberPassword(input: {
  enterpriseId: string;
  actorIdentityId: string | null;
  memberId: string;
}) {
  const temporaryCredential = generateTemporaryCredential();
  const passwordHash = await hashUserPassword(temporaryCredential);
  const expiresAt = temporaryCredentialExpiry();
  const result = await prisma.$transaction(async tx => {
    const member = await tx.user.findFirst({
      where: { id: input.memberId, enterpriseId: input.enterpriseId },
      select: { id: true, identityId: true }
    });
    if (!member?.identityId) return null;
    await tx.unifiedUser.update({ where: { id: member.identityId }, data: {
      passwordHash,
      mustChangePassword: true,
      temporaryCredentialExpiresAt: expiresAt,
      authVersion: { increment: 1 }
    } });
    await tx.user.update({ where: { id: member.id }, data: { passwordHash, authVersion: { increment: 1 } } });
    await tx.accountAuditEvent.create({ data: {
      actorIdentityId: input.actorIdentityId,
      targetIdentityId: member.identityId,
      enterpriseId: input.enterpriseId,
      action: "PASSWORD_RESET_BY_ADMIN",
      outcome: "SUCCESS"
    } });
    return { temporaryCredentialExpiresAt: expiresAt };
  });
  return result ? { ...result, temporaryCredential } : null;
}
