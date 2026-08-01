import { getBattleState } from "@/lib/battle-store";
export const dynamic = "force-dynamic";
export default async function AdvisorPage() { const state = await getBattleState(); return <main className="shell"><section className="hero"><p>MarketClaw Core</p><h1>参谋部</h1><p>选择客户后进入分析流程。</p></section><section className="panel"><a className="primary" href="/wecom-sidebar/customer-sandbox">进入客户沙盘</a><p>当前客户：{state.customers[0]?.name ?? "暂无客户"}</p></section></main>; }
