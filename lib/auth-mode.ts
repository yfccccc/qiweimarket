import { prisma } from "@/lib/prisma";

export type AuthenticationMode = "disabled" | "required";

export function getAuthenticationMode(): AuthenticationMode {
  return process.env.AUTH_MODE === "disabled" ? "disabled" : "required";
}

export function assertAuthenticationModeAllowed() {
  const mode = getAuthenticationMode();
  if (process.env.NODE_ENV === "production" && mode === "disabled") {
    throw new Error("AUTH_MODE=disabled is forbidden in production");
  }
  return mode;
}

export async function requireApplicationIdentity() {
  const mode = assertAuthenticationModeAllowed();
  if (mode !== "disabled") {
    throw new Error("Authentication is required and no authenticated session is available");
  }
  const user = await prisma.user.findUnique({
    where: { email: "sales@marketclaw.local" },
    include: { enterprise: true }
  });
  if (!user || !user.enabled) throw new Error("Local development identity is unavailable");
  return {
    mode,
    userId: user.id,
    userName: user.name,
    enterpriseId: user.enterpriseId,
    enterpriseName: user.enterprise.name
  };
}
