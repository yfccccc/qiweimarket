import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";
export default async function CnasSalesPage() {
  const [pack, documents, replies, lead] = await Promise.all([
    prisma.businessPack.findUnique({ where: { id: "bp-cnas-sample" } }),
    prisma.arsenalItem.findMany({ where: { businessPackId: "bp-cnas-sample", id: { in: ["mat-001", "mat-002", "mat-003", "mat-004", "mat-005", "mat-006", "mat-007", "mat-008"] } }, orderBy: { id: "asc" } }),
    prisma.replyPhrase.findMany({ where: { businessPackId: "bp-cnas-sample" }, orderBy: { id: "asc" } }),
    prisma.customer.findUnique({ where: { id: "lead-001" } })
  ]);
  return <main className="shell"><section className="hero"><p>{pack?.name ?? "CNAS"}</p><h1>CNAS客户作战入口</h1><p>示例客户：{lead?.name ?? "未找到"}</p></section><section className="cards"><article className="card"><strong>资料 {documents.length} 份</strong>{documents.map(item => <p key={item.id}>{item.title}</p>)}</article><article className="card"><strong>回复 {replies.length} 条</strong>{replies.map(item => <p key={item.id}>{item.title}</p>)}</article></section><a className="primary" href="/wecom-sidebar/customer-sandbox">进入客户沙盘</a></main>;
}
