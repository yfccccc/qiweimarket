import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertAuthenticationModeAllowed } from "@/lib/auth-mode";
import { verifyProductionCredentials } from "@/lib/auth/production-credentials";
import {
  createMarketClawSession,
  MARKETCLAW_SESSION_COOKIE,
  MARKETCLAW_SESSION_MAX_AGE_SECONDS,
  productionSessionConfigurationReady
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

export async function POST(request: Request) {
  if (assertAuthenticationModeAllowed() !== "required") {
    return noStore(NextResponse.json({ error: "Production login is unavailable in test mode" }, { status: 409 }));
  }
  if (!productionSessionConfigurationReady()) {
    return noStore(NextResponse.json({ error: "Authentication configuration is unavailable" }, { status: 503 }));
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (!Number.isFinite(contentLength) || contentLength > 8_192) {
    return noStore(NextResponse.json({ error: "Invalid credentials" }, { status: 400 }));
  }
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const verifiedEmail = await verifyProductionCredentials(email, password);
  if (!verifiedEmail) return noStore(NextResponse.json({ error: "Invalid credentials" }, { status: 401 }));
  const user = await prisma.user.findUnique({ where: { email: verifiedEmail }, select: { email: true, enabled: true, enterpriseId: true } });
  if (!user?.enabled || !user.enterpriseId) return noStore(NextResponse.json({ error: "Invalid credentials" }, { status: 401 }));
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(MARKETCLAW_SESSION_COOKIE, await createMarketClawSession(user.email), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MARKETCLAW_SESSION_MAX_AGE_SECONDS
  });
  return noStore(response);
}
