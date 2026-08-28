import { BattleConsole } from "@/components/battle-console";
import { resolveBattleContext } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function ActionLogPage({ searchParams }: { searchParams?: Promise<{ businessPackId?: string; customerId?: string; context?: string }> }) {
  const query = await searchParams;
  const identity = await requireApplicationIdentity();
  const safeContextUnavailable = query?.context === "unavailable";
  const context = await resolveBattleContext({ enterpriseId: identity.enterpriseId, businessPackId: safeContextUnavailable ? undefined : query?.businessPackId, customerId: safeContextUnavailable ? undefined : query?.customerId, autoSelectSingleCustomer: false });
  if (!safeContextUnavailable && context.failure) redirect(`/wecom-sidebar/action-log?context=unavailable`);
  const renderedFailure = safeContextUnavailable ? "invalid_business_pack" : context.failure;
  if (!safeContextUnavailable && !context.failure && context.resolvedCustomerId && (query?.businessPackId !== context.resolvedBusinessPackId || query?.customerId !== context.resolvedCustomerId)) redirect(`/wecom-sidebar/action-log?businessPackId=${encodeURIComponent(context.resolvedBusinessPackId)}&customerId=${encodeURIComponent(context.resolvedCustomerId)}`);
  return <BattleConsole initialModule="record" initialState={context.state} channel="wecom" actionLogFocus initialCustomerId={renderedFailure ? "" : context.resolvedCustomerId} contextFailure={renderedFailure} autoSelectSingleCustomer={false} />;
}
