import { BattleConsole } from "@/components/battle-console";
import { resolveBattleContext } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function CustomerSandboxPage({ searchParams }: { searchParams?: Promise<{ businessPackId?: string; customerId?: string }> }) {
  const query = await searchParams;
  const identity = await requireApplicationIdentity();
  const context = await resolveBattleContext({ enterpriseId: identity.enterpriseId, businessPackId: query?.businessPackId, customerId: query?.customerId, autoSelectSingleCustomer: false });
  if (!context.failure && context.resolvedCustomerId && (query?.businessPackId !== context.resolvedBusinessPackId || query?.customerId !== context.resolvedCustomerId)) redirect(`/wecom-sidebar/customer-sandbox?businessPackId=${encodeURIComponent(context.resolvedBusinessPackId)}&customerId=${encodeURIComponent(context.resolvedCustomerId)}`);
  return <BattleConsole initialModule="customer" initialState={context.state} channel="wecom" customerSandboxFocus initialCustomerId={context.resolvedCustomerId} contextFailure={context.failure} autoSelectSingleCustomer={false} />;
}
