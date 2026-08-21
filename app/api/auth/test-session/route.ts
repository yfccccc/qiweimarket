import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { assertAuthenticationModeAllowed, TEST_AUTH_COOKIE, TEST_IDENTITIES, type TestIdentityId } from "@/lib/auth-mode";

function normalize(value: unknown): TestIdentityId {
  return value === "test-admin" ? "test-admin" : "test-sales";
}

export async function GET() {
  const mode = assertAuthenticationModeAllowed();
  if (mode !== "test") return NextResponse.json({ mode, testAuthAvailable: false });
  const identity = normalize((await cookies()).get(TEST_AUTH_COOKIE)?.value);
  return NextResponse.json({ mode, testAuthAvailable: true, identity, role: TEST_IDENTITIES[identity].role });
}

export async function POST(request: Request) {
  const mode = assertAuthenticationModeAllowed();
  if (mode !== "test") return NextResponse.json({ error: "Test auth mode is not enabled" }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const identity = normalize(body.identity);
  (await cookies()).set(TEST_AUTH_COOKIE, identity, { httpOnly: true, sameSite: "lax", path: "/" });
  return NextResponse.json({ mode, identity, role: TEST_IDENTITIES[identity].role });
}

export async function DELETE() {
  assertAuthenticationModeAllowed();
  (await cookies()).delete(TEST_AUTH_COOKIE);
  return NextResponse.json({ cleared: true });
}
