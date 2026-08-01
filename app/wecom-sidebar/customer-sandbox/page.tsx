import { BattleConsole } from "@/components/battle-console";
import { getBattleState } from "@/lib/battle-store";
export const dynamic = "force-dynamic";
export default async function CustomerSandboxPage() { return <BattleConsole initialState={await getBattleState()} />; }
