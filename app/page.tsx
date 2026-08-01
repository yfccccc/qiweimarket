import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireApplicationIdentity();
  return <BattleConsole initialState={await getBattleState()} />;
}
