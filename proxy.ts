import { NextResponse, type NextRequest } from "next/server";
import { MARKETCLAW_SESSION_COOKIE, verifyMarketClawSession } from "@/lib/auth/session";

const EXACT_PUBLIC_PATHS = new Set([
  "/api/integrations/content-supply/v1/assets", // Dedicated server signature authentication; never session auth.
  "/login",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/health",
  "/api/wecom/events",
  "/api/wecom/command",
  "/api/wecom/install",
  "/api/wecom/install/callback",
  "/api/wecom/oauth/start",
  "/api/wecom/oauth/callback",
  "/wecom",
  "/wecom/status",
  "/WW_verify_7VkMZloyPsZ6hAPH.txt"
]);

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

function safeRedirectPath(value: string) {
  return value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/";
}

function testModeAvailable() {
  return process.env.NODE_ENV !== "production" && ["test", "disabled"].includes(process.env.AUTH_MODE ?? "");
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/_next/") || pathname === "/favicon.ico" || EXACT_PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }
  if (testModeAvailable()) return NextResponse.next();
  if (process.env.NODE_ENV === "production" && process.env.AUTH_MODE !== "required") {
    return noStore(NextResponse.json({ error: "Authentication configuration is unavailable" }, { status: 503 }));
  }
  const session = await verifyMarketClawSession(request.cookies.get(MARKETCLAW_SESSION_COOKIE)?.value);
  if (session) return noStore(NextResponse.next());
  if (pathname.startsWith("/api/")) {
    return noStore(NextResponse.json({ error: "Authentication required" }, { status: 401 }));
  }
  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  login.searchParams.set("redirect", safeRedirectPath(`${pathname}${search}`));
  return noStore(NextResponse.redirect(login, 307));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]
};
