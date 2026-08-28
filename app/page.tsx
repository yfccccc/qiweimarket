import { BattleConsole } from "@/components/battle-console";
import { resolveBattleContext } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams?: Promise<{ businessPackId?: string; customerId?: string; module?: string }> }) {
  const query = await searchParams;
  const identity = await requireApplicationIdentity();
  const context = await resolveBattleContext({ enterpriseId: identity.enterpriseId, businessPackId: query?.businessPackId, customerId: query?.customerId });
  const requestedBusinessPackId = query?.businessPackId?.trim() || "";
  const requestedCustomerId = query?.customerId?.trim() || "";
  if (!context.failure && context.resolvedCustomerId && (requestedBusinessPackId !== context.resolvedBusinessPackId || requestedCustomerId !== context.resolvedCustomerId)) {
    const params = new URLSearchParams();
    params.set("businessPackId", context.resolvedBusinessPackId);
    if (context.resolvedCustomerId) params.set("customerId", context.resolvedCustomerId);
    if (query?.module) params.set("module", query.module);
    redirect(`/?${params.toString()}`);
  }
  return <BattleConsole initialModule={query?.module} initialState={context.state} initialCustomerId={context.resolvedCustomerId} contextFailure={context.failure} />;
}
