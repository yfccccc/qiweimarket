import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { MARKETCLAW_SESSION_COOKIE, verifyMarketClawSession } from "@/lib/auth/session";

export type AuthenticationMode = "disabled" | "required" | "test";
export type ApplicationRole = "sales" | "admin";
export type PlatformRole = "platform_admin";

export const TEST_AUTH_COOKIE = "marketclaw_test_identity";
export const DEFAULT_TEST_IDENTITY = "test-sales";
export const TEST_IDENTITIES = {
  "test-sales": { email: "test-sales@marketclaw.local", role: "sales" as const },
  "test-admin": { email: "test-admin@marketclaw.local", role: "admin" as const }
};

export type TestIdentityId = keyof typeof TEST_IDENTITIES;

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("Authentication is required");
    this.name = "AuthenticationRequiredError";
  }
}

export class AuthorizationRequiredError extends Error {
  constructor() {
    super("当前账号无访问权限");
    this.name = "AuthorizationRequiredError";
  }
}

export function getAuthenticationMode(): AuthenticationMode {
  if (process.env.AUTH_MODE === "test") return "test";
  if (process.env.AUTH_MODE === "disabled" && process.env.NODE_ENV !== "production") return "test";
  return process.env.AUTH_MODE === "disabled" ? "disabled" : "required";
}

export function assertAuthenticationModeAllowed() {
  const mode = getAuthenticationMode();
  if (process.env.NODE_ENV === "production" && (mode === "disabled" || mode === "test")) {
    throw new Error(`AUTH_MODE=${mode} is forbidden in production`);
  }
  return mode;
}

function normalizeTestIdentity(value?: string): TestIdentityId {
  return value === "test-admin" ? "test-admin" : DEFAULT_TEST_IDENTITY;
}

async function testIdentityFromCookie(): Promise<TestIdentityId> {
  return normalizeTestIdentity((await cookies()).get(TEST_AUTH_COOKIE)?.value);
}

async function loadIdentityByEmail(email: string, mode: AuthenticationMode, authVersion = 0) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { enterprise: true }
  });
  if (!user || !user.enabled) throw new AuthenticationRequiredError();
  if (mode === "required" && user.authVersion !== authVersion) throw new AuthenticationRequiredError();
  if (user.role !== "sales" && user.role !== "admin") throw new AuthenticationRequiredError();
  return {
    mode,
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    role: user.role as ApplicationRole,
    enterpriseId: user.enterpriseId,
    enterpriseName: user.enterprise.name
  };
}

export async function requireApplicationIdentity() {
  const mode = assertAuthenticationModeAllowed();
  if (mode === "required") {
    const session = await verifyMarketClawSession((await cookies()).get(MARKETCLAW_SESSION_COOKIE)?.value);
    if (!session || session.subject !== "enterprise") throw new AuthenticationRequiredError();
    return loadIdentityByEmail(session.email, mode, session.authVersion ?? 0);
  }
  if (mode === "test") {
    const selected = TEST_IDENTITIES[await testIdentityFromCookie()];
    return loadIdentityByEmail(selected.email, mode);
  }
  return loadIdentityByEmail("sales@marketclaw.local", mode);
}

export async function requirePlatformAdminIdentity() {
  const mode = assertAuthenticationModeAllowed();
  if (mode !== "required") throw new AuthenticationRequiredError();
  const session = await verifyMarketClawSession((await cookies()).get(MARKETCLAW_SESSION_COOKIE)?.value);
  if (!session || session.subject !== "platform") throw new AuthenticationRequiredError();
  const administrator = await prisma.platformAdmin.findUnique({
    where: { email: session.email },
    select: { id: true, name: true, email: true, enabled: true }
  });
  if (!administrator?.enabled) throw new AuthenticationRequiredError();
  return {
    mode,
    platformAdminId: administrator.id,
    userName: administrator.name,
    userEmail: administrator.email,
    role: "platform_admin" as const
  };
}

export async function requireAdminIdentity() {
  const identity = await requireApplicationIdentity();
  if (identity.role !== "admin") throw new AuthorizationRequiredError();
  return identity;
}
