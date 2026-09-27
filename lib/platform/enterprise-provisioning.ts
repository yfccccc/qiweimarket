import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashUserPassword } from "@/lib/auth/production-credentials";
import { WHOLE_WOOD_BUSINESS_PACK_V1 } from "@/lib/business-pack/whole-wood-v1";
import {
  calculateEnterpriseExpireAt,
  DEFAULT_ENTERPRISE_SOURCE_TYPE,
  DEFAULT_ENTERPRISE_TYPE,
  DEFAULT_SERVICE_DURATION_DAYS,
  type EnterpriseSourceType,
  type EnterpriseType
} from "@/lib/platform/enterprise-lifecycle-contract";

export type EnterpriseProvisioningInput = {
  platformAdminId: string;
  enterpriseName: string;
  administratorName: string;
  administratorEmail: string;
  administratorPassword: string;
  enterpriseType?: EnterpriseType;
  sourceType?: EnterpriseSourceType;
  serviceDurationDays?: number;
};

export async function listPlatformEnterprises() {
  const enterprises = await prisma.enterprise.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      createdAt: true,
      enterpriseType: true,
      enterpriseStatus: true,
      activatedAt: true,
      serviceDurationDays: true,
      expireAt: true,
      sourceType: true,
      deletionRequestedAt: true,
      _count: { select: { users: true, wecomAuthorizations: true } },
      users: { where: { role: "admin", enabled: true }, select: { id: true } },
      websiteProvisioning: { select: { createdAt: true } },
      businessPacks: {
        where: { enabled: true },
        orderBy: { id: "asc" },
        take: 1,
        select: { name: true }
      },
      stages: {
        where: { value: { in: WHOLE_WOOD_BUSINESS_PACK_V1.stages.map(stage => stage.value) } },
        select: { value: true }
      },
      aiUsageEvents: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      contentAudits: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      platformImpersonationSessions: { orderBy: { startedAt: "desc" }, take: 1, select: { startedAt: true } }
    }
  });
  const wholeWoodCodes = new Set(WHOLE_WOOD_BUSINESS_PACK_V1.stages.map(stage => stage.value));
  return enterprises.map(enterprise => {
    const activityCandidates = [
      enterprise.aiUsageEvents[0]?.createdAt,
      enterprise.contentAudits[0]?.createdAt,
      enterprise.platformImpersonationSessions[0]?.startedAt
    ].filter((value): value is Date => Boolean(value));
    const wholeWoodInstalled = new Set(enterprise.stages.map(stage => stage.value)).size === wholeWoodCodes.size;
    return {
      ...enterprise,
      businessPackName: wholeWoodInstalled ? WHOLE_WOOD_BUSINESS_PACK_V1.name : enterprise.businessPacks[0]?.name ?? null,
      lastActiveAt: activityCandidates.length
        ? new Date(Math.max(...activityCandidates.map(value => value.getTime())))
        : null
    };
  });
}

export async function provisionWebsiteEnterprise(input: EnterpriseProvisioningInput) {
  const passwordHash = await hashUserPassword(input.administratorPassword);
  const activatedAt = new Date();
  const serviceDurationDays = input.serviceDurationDays ?? DEFAULT_SERVICE_DURATION_DAYS;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtextextended(${`marketclaw:account-email:${input.administratorEmail}`}, 0))`;
        const [platformEmailCollision, userEmailCollision] = await Promise.all([
          tx.platformAdmin.findUnique({ where: { email: input.administratorEmail }, select: { id: true } }),
          tx.user.findUnique({ where: { email: input.administratorEmail }, select: { id: true } })
        ]);
        if (platformEmailCollision || userEmailCollision) throw new Error("ACCOUNT_EMAIL_ALREADY_EXISTS");
        const platformAdministrator = await tx.platformAdmin.findUnique({
          where: { id: input.platformAdminId }, select: { id: true, enabled: true }
        });
        if (!platformAdministrator?.enabled) throw new Error("PLATFORM_ADMIN_UNAVAILABLE");
        const enterprise = await tx.enterprise.create({
          data: {
            name: input.enterpriseName,
            enterpriseType: input.enterpriseType ?? DEFAULT_ENTERPRISE_TYPE,
            enterpriseStatus: "active",
            activatedAt,
            serviceDurationDays,
            expireAt: calculateEnterpriseExpireAt(activatedAt, serviceDurationDays),
            sourceType: input.sourceType ?? DEFAULT_ENTERPRISE_SOURCE_TYPE
          }
        });
        await tx.enterpriseWebsiteProvisioning.create({
          data: { enterpriseId: enterprise.id, platformAdminId: input.platformAdminId }
        });
        const administrator = await tx.user.create({
          data: {
            enterpriseId: enterprise.id,
            name: input.administratorName,
            email: input.administratorEmail,
            role: "admin",
            passwordHash,
            enabled: true
          },
          select: { id: true, name: true, email: true, role: true, enabled: true }
        });
        const businessPack = await tx.businessPack.create({
          data: {
            id: `bp-web-${randomUUID()}`,
            enterpriseId: enterprise.id,
            name: `${input.enterpriseName}基础资料`,
            enabled: true
          },
          select: { id: true, name: true }
        });
        return { enterprise, administrator, businessPack };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error("ENTERPRISE_PROVISIONING_RETRY_EXHAUSTED");
}
