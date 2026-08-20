import { NextResponse } from "next/server";
import { MARKETCLAW_SESSION_COOKIE } from "@/lib/auth/session";

export async function POST() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(MARKETCLAW_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}
