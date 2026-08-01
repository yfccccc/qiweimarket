import { NextResponse } from "next/server";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export async function GET() {
  await requireApplicationIdentity();
  return NextResponse.json(await getBattleState());
}
