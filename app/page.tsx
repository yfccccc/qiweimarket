import { BattleConsole } from "@/components/battle-console";
import { resolveBattleContext } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams?: { businessPackId?: string; customerId?: string; module?: string } }) {
  const identity = await requireApplicationIdentity();
  const context = await resolveBattleContext({ enterpriseId: identity.enterpriseId, businessPackId: searchParams?.businessPackId, customerId: searchParams?.customerId });
  if (searchParams?.businessPackId !== context.resolvedBusinessPackId || searchParams?.customerId !== context.resolvedCustomerId) {
    const params = new URLSearchParams();
    params.set("businessPackId", context.resolvedBusinessPackId);
    if (context.resolvedCustomerId) params.set("customerId", context.resolvedCustomerId);
    if (searchParams?.module) params.set("module", searchParams.module);
    redirect(`/?${params.toString()}`);
  }
  return <BattleConsole initialModule={searchParams?.module} initialState={context.state} initialCustomerId={context.resolvedCustomerId} />;
}
