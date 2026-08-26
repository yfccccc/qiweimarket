import { NextResponse } from "next/server";
import { releaseIdentity } from "@/lib/release-identity";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!releaseIdentity) {
    return NextResponse.json(
      { error: "release identity unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
  return NextResponse.json(releaseIdentity, {
    headers: { "Cache-Control": "no-store, max-age=0" }
  });
}
