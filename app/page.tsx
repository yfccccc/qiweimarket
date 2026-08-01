import { BattleConsole } from "@/components/battle-console";
import { getInitialBattleState } from "@/lib/battle-store";

export default function Page() {
  return <BattleConsole initialState={getInitialBattleState()} />;
}
