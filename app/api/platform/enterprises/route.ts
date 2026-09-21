import { NextResponse } from "next/server";
import { AuthenticationRequiredError, requirePlatformAdminIdentity } from "@/lib/auth-mode";
import { MAXIMUM_USER_PASSWORD_LENGTH, MINIMUM_USER_PASSWORD_LENGTH } from "@/lib/auth/production-credentials";
import { listPlatformEnterprises, provisionWebsiteEnterprise } from "@/lib/platform/enterprise-provisioning";

async function platformIdentityOrResponse() {
  try {
    return await requirePlatformAdminIdentity();
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) return NextResponse.json({ error: "请使用平台管理员账号登录" }, { status: 401 });
    throw error;
  }
}

export async function GET() {
  const identity = await platformIdentityOrResponse();
  if (identity instanceof NextResponse) return identity;
  const enterprises = await listPlatformEnterprises();
  return NextResponse.json({
    platformAdministrator: { name: identity.userName, email: identity.userEmail },
    enterprises: enterprises.map(enterprise => ({
      id: enterprise.id,
      name: enterprise.name,
      createdAt: enterprise.createdAt,
      memberCount: enterprise._count.users,
      activeAdministratorCount: enterprise.users.length,
      wecomAuthorizationCount: enterprise._count.wecomAuthorizations,
      websiteProvisionedAt: enterprise.websiteProvisioning?.createdAt ?? null
    }))
  });
}

export async function POST(request: Request) {
  const identity = await platformIdentityOrResponse();
  if (identity instanceof NextResponse) return identity;
  const body = await request.json().catch(() => null);
  const enterpriseName = typeof body?.enterpriseName === "string" ? body.enterpriseName.trim() : "";
  const administratorName = typeof body?.administratorName === "string" ? body.administratorName.trim() : "";
  const administratorEmail = typeof body?.administratorEmail === "string" ? body.administratorEmail.trim().toLowerCase() : "";
  const administratorPassword = typeof body?.administratorPassword === "string" ? body.administratorPassword : "";
  if (!enterpriseName || enterpriseName.length > 120) return NextResponse.json({ error: "企业名称不能为空且不能超过 120 个字符" }, { status: 400 });
  if (!administratorName || administratorName.length > 80) return NextResponse.json({ error: "管理员姓名不能为空且不能超过 80 个字符" }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(administratorEmail) || administratorEmail.length > 320) return NextResponse.json({ error: "管理员邮箱格式无效" }, { status: 400 });
  if (administratorPassword.length < MINIMUM_USER_PASSWORD_LENGTH || administratorPassword.length > MAXIMUM_USER_PASSWORD_LENGTH) {
    return NextResponse.json({ error: `密码长度必须为 ${MINIMUM_USER_PASSWORD_LENGTH}-${MAXIMUM_USER_PASSWORD_LENGTH} 个字符` }, { status: 400 });
  }
  try {
    const result = await provisionWebsiteEnterprise({
      platformAdminId: identity.platformAdminId,
      enterpriseName,
      administratorName,
      administratorEmail,
      administratorPassword
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "ACCOUNT_EMAIL_ALREADY_EXISTS") {
      return NextResponse.json({ error: "该邮箱已用于其他账号" }, { status: 409 });
    }
    throw error;
  }
}
