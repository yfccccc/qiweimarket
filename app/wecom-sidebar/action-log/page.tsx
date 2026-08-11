import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
export const dynamic = "force-dynamic";
export default async function ActionLogPage({ searchParams }: { searchParams?: { businessPackId?: string; customerId?: string } }) { await requireApplicationIdentity(); return <BattleConsole initialModule="record" initialState={await getBattleState(searchParams?.businessPackId)} channel="wecom" actionLogFocus initialCustomerId={searchParams?.customerId ?? null} />; }
