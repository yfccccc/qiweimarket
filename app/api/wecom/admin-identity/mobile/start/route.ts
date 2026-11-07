import { NextRequest, NextResponse } from "next/server";
import { ADMIN_PHONE_COOKIE, claimAdminPhoneInvitation } from "@/lib/wecom/admin-verification-session";
import { adminPhoneOrigin, adminPhoneOAuthUrl, assertAdminPhoneSponsor } from "@/lib/wecom/admin-phone-verification";
import { verificationFailure } from "@/lib/wecom/admin-verification-http";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== adminPhoneOrigin()) throw new Error("ORIGIN_MISMATCH");
    // Fixed small form; never accept caller-selected Tenant, Suite, Corp or redirect.
    const body = await request.text();
    if (body.length > 200) throw new Error("ADMIN_VERIFICATION_INVALID");
    const form = new URLSearchParams(body);
    if (form.size !== 1 || form.getAll("challenge").length !== 1) throw new Error("ADMIN_VERIFICATION_INVALID");
    const { item, cookie } = claimAdminPhoneInvitation(form.get("challenge") || "");
    await assertAdminPhoneSponsor(item);
    const response = NextResponse.json({ url: adminPhoneOAuthUrl(item) }, { headers: {
      "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    response.cookies.set(ADMIN_PHONE_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "lax", maxAge: Math.max(0, Math.floor((item.expiresAt - Date.now()) / 1000)), path: "/" });
    return response;
  } catch (error) { return verificationFailure(error); }
}
