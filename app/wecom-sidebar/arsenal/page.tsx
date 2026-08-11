import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
export const dynamic = "force-dynamic";
export default async function ArsenalPage({ searchParams }: { searchParams?: { businessPackId?: string; customerId?: string } }) { await requireApplicationIdentity(); return <BattleConsole initialModule="arsenal" initialState={await getBattleState(searchParams?.businessPackId)} channel="wecom" arsenalFocus initialCustomerId={searchParams?.customerId ?? null} />; }
