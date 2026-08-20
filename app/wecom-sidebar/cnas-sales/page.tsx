import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export default async function CnasSalesPage() {
  const identity = await requireApplicationIdentity();
  return <BattleConsole initialModule="advisor" initialState={await getBattleState(identity.enterpriseId, "bp-cnas-sample")} channel="wecom" />;
}
