import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
export const dynamic = "force-dynamic";
export default async function CustomerSandboxPage({ searchParams }: { searchParams?: { businessPackId?: string; customerId?: string } }) { await requireApplicationIdentity(); return <BattleConsole initialModule="customer" initialState={await getBattleState(searchParams?.businessPackId)} channel="wecom" customerSandboxFocus initialCustomerId={searchParams?.customerId ?? null} />; }
