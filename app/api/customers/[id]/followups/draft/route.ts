import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { prisma } from "@/lib/prisma";
import { runWithAiUsageContext } from "@/lib/ai/usage-ledger";
import { organizeFollowupDraft } from "@/lib/sales/followup-draft";
import { salesError, SalesFlowError } from "@/lib/sales/api-error";
import { customerStageOrder, customerStageSelect, effectiveCustomerStage } from "@/lib/customer-stage";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApplicationIdentity();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const sourceText = typeof body?.sourceText === "string" ? body.sourceText.trim() : "";
    if (!sourceText || sourceText.length > 4000) throw new SalesFlowError("INVALID_INPUT", 400, "请输入最多4000字的本次沟通内容");
    const customer = await prisma.customer.findFirst({ where: { id, enterpriseId: actor.enterpriseId, businessPack: { enabled: true } },
      select: { name: true, stage: true, currentStage: { select: customerStageSelect }, nextAction: true } });
    if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不属于当前企业");
    const stages = await prisma.stageOption.findMany({ where: { enterpriseId: actor.enterpriseId }, orderBy: customerStageOrder, select: customerStageSelect });
    const stage = effectiveCustomerStage(customer.currentStage, customer.stage, stages);
    const draft = await runWithAiUsageContext({ enterpriseId: actor.enterpriseId, memberId: actor.userId, memberName: actor.userName, memberRole: actor.role, feature: "followup_draft", operationSource: "enterprise", actualOperator: actor.userId },
      () => organizeFollowupDraft({ sourceText, customer: { name: customer.name, currentStageId: stage?.id ?? "", nextAction: customer.nextAction }, stages: stages.filter(item => item.enabled).map(({ id, label }) => ({ id, label })) }));
    return NextResponse.json({ draft }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) { return salesError(error); }
}
