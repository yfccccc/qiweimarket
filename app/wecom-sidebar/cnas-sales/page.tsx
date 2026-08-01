import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export default async function CnasSalesPage() {
  await requireApplicationIdentity();
  return <BattleConsole initialModule="advisor" initialState={await getBattleState("bp-cnas-sample")} channel="wecom" />;
}
