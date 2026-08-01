import { prisma } from "@/lib/prisma";
import { ActionLogForm } from "@/components/action-log-form";
export const dynamic = "force-dynamic";
export default async function ActionLogPage() {
  const records = await prisma.battleRecord.findMany({ where: { businessPackId: "bp-cnas-sample" }, orderBy: { createdAt: "desc" } });
  return <main className="shell"><section className="hero"><p>MarketClaw Core</p><h1>作战记录</h1></section><ActionLogForm /><section className="panel"><strong>已保存记录</strong>{records.map(record => <p key={record.id}>{record.createdAt.toISOString()} / {record.finalReply}</p>)}</section></main>;
}
