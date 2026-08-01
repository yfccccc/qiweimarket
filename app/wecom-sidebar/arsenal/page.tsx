import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";
export default async function ArsenalPage() {
  const items = await prisma.arsenalItem.findMany({ where: { businessPackId: "bp-cnas-sample", status: "published" }, orderBy: { title: "asc" } });
  return <main className="shell"><section className="hero"><p>MarketClaw Core</p><h1>武器库</h1><p>当前业务包资料。</p></section><section className="cards">{items.map(item => <article className="card" key={item.id}><strong>{item.title}</strong><p>{item.description}</p></article>)}</section></main>;
}
