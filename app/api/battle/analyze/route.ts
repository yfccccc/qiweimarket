import { NextResponse } from "next/server";
import { analyzeCustomer } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export async function POST(request: Request) {
  await requireApplicationIdentity();
  const body = await request.json().catch(() => null);
  try {
    return NextResponse.json({ analysis: await analyzeCustomer(String(body?.customerId || ""), String(body?.communication || "")) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "分析失败" }, { status: 404 });
  }
}
