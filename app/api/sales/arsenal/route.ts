import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { parseArsenalSolutionContent } from "@/lib/arsenal-solution";
import { arsenalResourceUrl } from "@/lib/battle-store";
import { availableArsenalWhere } from "@/lib/integration/arsenal-access";
import { isCustomerSendableScript } from "@/lib/internal-metadata-guard";
import { prisma } from "@/lib/prisma";
import { salesError } from "@/lib/sales/api-error";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireApplicationIdentity();
    const items = await prisma.arsenalItem.findMany({
      where: { enterpriseId: actor.enterpriseId, ...availableArsenalWhere() },
      orderBy: { title: "asc" },
      take: 200,
      select: {
        id: true, title: true, category: true, description: true, script: true, contentJson: true,
        sourceAssetId: true, relatedStage: { select: { label: true } }
      }
    });
    return NextResponse.json({ items: items.map(({ contentJson, script, relatedStage, ...item }) => ({
      ...item,
      ...parseArsenalSolutionContent(contentJson),
      applicableStage: relatedStage?.label ?? "",
      script: !item.sourceAssetId && isCustomerSendableScript(script) ? script : "",
      url: item.sourceAssetId ? "" : arsenalResourceUrl(contentJson)
    })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return salesError(error);
  }
}
