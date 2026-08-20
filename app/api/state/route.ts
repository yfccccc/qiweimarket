import { NextResponse } from "next/server";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireApplicationIdentity();
  const url = new URL(request.url);
  return NextResponse.json(await getBattleState(identity.enterpriseId, url.searchParams.get("businessPackId") ?? undefined));
}
