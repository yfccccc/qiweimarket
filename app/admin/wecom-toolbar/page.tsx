import { PageHeading } from "@/components/admin/admin-shell";
import { WecomConnectionOverview } from "@/components/admin/wecom-toolbar-configuration";
import { requireAdminIdentity } from "@/lib/auth-mode";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function WecomConnectionPage() {
  const identity = await requireAdminIdentity();
  const localAcceptance = process.env.NODE_ENV !== "production";
  const authorization = localAcceptance ? null : await prisma.wecomAuthorization.findFirst({
    where: { enterpriseId: identity.enterpriseId },
    orderBy: { updatedAt: "desc" },
    select: { suiteId: true, corpId: true, authorizationStatus: true, updatedAt: true, _count: { select: { employeeBindings: true } } }
  });
  const active = authorization?.authorizationStatus === "active";
  const connection = localAcceptance
    ? "local_not_connected" as const
    : active ? "connected" as const
      : authorization ? "permission_incomplete" as const : "authorization_required" as const;
  return <>
    <PageHeading title="企业微信连接" description="查看企业授权、成员范围、功能入口和会话权限状态。技术配置由平台统一管理。" />
    <WecomConnectionOverview status={{
      enterpriseName: identity.enterpriseName,
      connection,
      memberCount: authorization ? authorization._count.employeeBindings : null,
      lastSyncAt: authorization?.updatedAt.toISOString() ?? null
    }} />
  </>;
}
