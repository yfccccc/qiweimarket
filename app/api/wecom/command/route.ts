import { NextResponse } from "next/server";
import { verifyWecomCallbackPost, verifyWecomCallbackUrl } from "@/lib/wecom/callback-service-adapter";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const result = verifyWecomCallbackUrl(new URL(request.url).searchParams);
  if (!result.ok) return NextResponse.json({ status: result.status }, { status: result.httpStatus });
  return new NextResponse(result.echo, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const result = await verifyWecomCallbackPost(request);
  if (!result.ok) return NextResponse.json({ status: result.status }, { status: result.httpStatus });
  return new NextResponse(result.response, {
    status: result.httpStatus,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
  });
}
