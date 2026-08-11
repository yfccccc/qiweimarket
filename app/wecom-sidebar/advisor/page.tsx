import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
export const dynamic = "force-dynamic";
export default async function AdvisorPage({ searchParams }: { searchParams?: { businessPackId?: string; customerId?: string } }) { await requireApplicationIdentity(); return <BattleConsole initialModule="advisor" initialState={await getBattleState(searchParams?.businessPackId)} channel="wecom" advisorFocus initialCustomerId={searchParams?.customerId ?? null} />; }
