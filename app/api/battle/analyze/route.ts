import { NextResponse } from "next/server";
import { analyzeCommunication, getInitialBattleState } from "@/lib/battle-store";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const customer = getInitialBattleState().customers.find(item => item.id === body?.customerId);
  if (!customer) return NextResponse.json({ error: "客户不存在" }, { status: 404 });
  return NextResponse.json({ analysis: analyzeCommunication(customer, String(body.communication || "")) });
}
