import type { Prisma } from "@prisma/client";
import { formalRecordWhere } from "@/lib/customer-report-contract";

type FactRecord = { actionTaken: string; analysisJson: string };

export function confirmedFollowupFacts(record: FactRecord) {
  try {
    const saved = JSON.parse(record.analysisJson);
    if (saved?.actualContactConfirmed !== true) return "";
    return [
      ["实际动作", record.actionTaken],
      ["实际结果", saved.organizedFollowup?.result],
      ["客户反馈", saved.customerResponse]
    ].filter(([, value]) => typeof value === "string" && value.trim()).map(([label, value]) => `${label}：${value.trim()}`).join("；");
  } catch {
    return "";
  }
}

export async function readConfirmedFollowupFacts(db: Pick<Prisma.TransactionClient, "battleRecord">, enterpriseId: string, customerId: string) {
  const records = await db.battleRecord.findMany({
    where: {
      customerId,
      customer: { enterpriseId },
      businessPack: { enterpriseId },
      AND: [formalRecordWhere(), { analysisJson: { contains: '"actualContactConfirmed":true' } }]
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 6,
    select: { actionTaken: true, analysisJson: true }
  });
  return records.map(confirmedFollowupFacts).filter(Boolean).join("\n").slice(0, 12000);
}
