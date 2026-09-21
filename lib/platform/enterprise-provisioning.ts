import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashUserPassword } from "@/lib/auth/production-credentials";

export type EnterpriseProvisioningInput = {
  platformAdminId: string;
  enterpriseName: string;
  administratorName: string;
  administratorEmail: string;
  administratorPassword: string;
};

export async function listPlatformEnterprises() {
  return prisma.enterprise.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      createdAt: true,
      _count: { select: { users: true, wecomAuthorizations: true } },
      users: { where: { role: "admin", enabled: true }, select: { id: true } },
      websiteProvisioning: { select: { createdAt: true } }
    }
  });
}

export async function provisionWebsiteEnterprise(input: EnterpriseProvisioningInput) {
  const passwordHash = await hashUserPassword(input.administratorPassword);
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
        const enterprise = await tx.enterprise.create({ data: { name: input.enterpriseName } });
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
