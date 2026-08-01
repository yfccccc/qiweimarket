import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams?: { businessPackId?: string; module?: string } }) {
  await requireApplicationIdentity();
  return <BattleConsole initialModule={searchParams?.module} initialState={await getBattleState(searchParams?.businessPackId)} />;
}
