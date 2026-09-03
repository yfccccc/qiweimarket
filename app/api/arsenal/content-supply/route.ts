import { prisma } from "@/lib/prisma";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { assertSameOrigin, listSuppliedArsenal, suppliedArsenalAction } from "@/lib/integration/arsenal-access";
import { boundedJson } from "@/lib/integration/content-supply-intake";
import { IntakeError } from "@/lib/integration/arsenal-envelope-v1";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return Response.json(await listSuppliedArsenal(prisma,await requireApplicationIdentity()),{headers:{"Cache-Control":"no-store"}}); }
  catch { return Response.json({code:"ACCESS_DENIED"},{status:403}); }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    return Response.json(await suppliedArsenalAction(prisma,await requireApplicationIdentity(),(await boundedJson(request,4096)).value),{headers:{"Cache-Control":"no-store"}});
  } catch(error) { return Response.json({code:error instanceof IntakeError ? error.code : "ACTION_DENIED"},{status:error instanceof IntakeError ? error.status : 403}); }
}
