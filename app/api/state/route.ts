import { NextResponse } from "next/server";
import { getBattleState } from "@/lib/battle-store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getBattleState());
}
