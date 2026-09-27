import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertAuthenticationModeAllowed } from "@/lib/auth-mode";
import { verifyProductionCredentials, verifyUserPassword } from "@/lib/auth/production-credentials";
import { loginClientAddress, productionLoginAttemptLimiter } from "@/lib/auth/login-attempt-limiter";
import {
  createMarketClawSession,
  MARKETCLAW_SESSION_COOKIE,
  MARKETCLAW_SESSION_MAX_AGE_SECONDS,
  productionSessionConfigurationReady
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";
const MAXIMUM_LOGIN_BODY_BYTES = 8_192;

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

async function readLoginBody(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) return null;
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (!Number.isFinite(declaredLength) || declaredLength > MAXIMUM_LOGIN_BODY_BYTES) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAXIMUM_LOGIN_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (assertAuthenticationModeAllowed() !== "required") {
    return noStore(NextResponse.json({ error: "Production login is unavailable in test mode" }, { status: 409 }));
  }
  if (!productionSessionConfigurationReady()) {
    return noStore(NextResponse.json({ error: "Authentication configuration is unavailable" }, { status: 503 }));
  }
  const body = await readLoginBody(request);
  if (!body) return noStore(NextResponse.json({ error: "Invalid credentials" }, { status: 400 }));
  const email = typeof body?.email === "string" ? body.email : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const address = loginClientAddress(request);
  const attempt = productionLoginAttemptLimiter.check(address, email);
  if (!attempt.allowed) {
    const response = NextResponse.json({ error: "Authentication temporarily unavailable" }, { status: 429 });
    response.headers.set("Retry-After", String(attempt.retryAfterSeconds));
    return noStore(response);
  }
  const normalizedEmail = email.trim().toLowerCase();
  const [user, platformAdministrator] = await Promise.all([
    prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        email: true,
        enabled: true,
        enterpriseId: true,
        role: true,
        passwordHash: true,
        authVersion: true,
        enterprise: { select: { enterpriseStatus: true } }
      }
    }),
    prisma.platformAdmin.findUnique({
      where: { email: normalizedEmail },
      select: { email: true, enabled: true, passwordHash: true }
    })
  ]);
  if (user && platformAdministrator) {
    productionLoginAttemptLimiter.recordFailure(address, email);
    return noStore(NextResponse.json({ error: "Invalid credentials" }, { status: 401 }));
  }
  const platformPasswordValid = platformAdministrator?.passwordHash
    ? await verifyUserPassword(password, platformAdministrator.passwordHash)
    : false;
  const databasePasswordValid = user?.passwordHash
    ? await verifyUserPassword(password, user.passwordHash)
    : false;
  const legacyEmail = user?.passwordHash ? null : await verifyProductionCredentials(email, password);
  const enterpriseCredentialsValid = databasePasswordValid || legacyEmail === normalizedEmail;
  const validEnterpriseUser = enterpriseCredentialsValid
    && user?.enabled
    && user.enterprise.enterpriseStatus === "active"
    && user.enterpriseId
    && ["sales", "admin"].includes(user.role);
  const validPlatformAdministrator = platformPasswordValid && platformAdministrator?.enabled;
  if (!validEnterpriseUser && !validPlatformAdministrator) {
    productionLoginAttemptLimiter.recordFailure(address, email);
    return noStore(NextResponse.json({ error: "Invalid credentials" }, { status: 401 }));
  }
  productionLoginAttemptLimiter.recordSuccess(address, email);
  const subject = validPlatformAdministrator ? "platform" : "enterprise";
  const authenticatedEmail = validPlatformAdministrator ? platformAdministrator.email : user!.email;
  const role = validPlatformAdministrator ? "platform_admin" : user!.role === "admin" ? "admin" : "sales";
  const response = NextResponse.json({ authenticated: true, role });
  response.cookies.set(MARKETCLAW_SESSION_COOKIE, await createMarketClawSession(authenticatedEmail, subject, Date.now(), validPlatformAdministrator ? 0 : user!.authVersion), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MARKETCLAW_SESSION_MAX_AGE_SECONDS
  });
  return noStore(response);
}
