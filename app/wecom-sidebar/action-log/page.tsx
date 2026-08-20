import { BattleConsole } from "@/components/battle-console";
import { resolveBattleContext } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function ActionLogPage({ searchParams }: { searchParams?: { businessPackId?: string; customerId?: string } }) {
  const identity = await requireApplicationIdentity();
  const context = await resolveBattleContext({ enterpriseId: identity.enterpriseId, businessPackId: searchParams?.businessPackId, customerId: searchParams?.customerId });
  if (searchParams?.businessPackId !== context.resolvedBusinessPackId || searchParams?.customerId !== context.resolvedCustomerId) redirect(`/wecom-sidebar/action-log?businessPackId=${encodeURIComponent(context.resolvedBusinessPackId)}&customerId=${encodeURIComponent(context.resolvedCustomerId)}`);
  return <BattleConsole initialModule="record" initialState={context.state} channel="wecom" actionLogFocus initialCustomerId={context.resolvedCustomerId} />;
}
