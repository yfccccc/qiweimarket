import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { BusinessPackUnavailableError, getBattleState } from "@/lib/battle-store";
import { AuthenticationRequiredError, requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const identity = await requireApplicationIdentity();
    return NextResponse.json(await getBattleState(identity.enterpriseId, url.searchParams.get("businessPackId") ?? undefined));
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof BusinessPackUnavailableError) {
      return NextResponse.json({
        error: {
          code: "RESOURCE_NOT_FOUND",
          message: "请求的资源不可用"
        }
      }, { status: 404 });
    }
    const correlationId = randomUUID();
    console.error("api_state_internal_error", {
      correlationId,
      errorName: error instanceof Error ? error.name : "UnknownError"
    });
    return NextResponse.json({
      error: {
        code: "INTERNAL_ERROR",
        message: "服务暂时不可用"
      }
    }, { status: 500 });
  }
}
