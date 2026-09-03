import { prisma } from "@/lib/prisma";
import { receiveContentSupply } from "@/lib/integration/content-supply-intake";
import { IntakeError } from "@/lib/integration/arsenal-envelope-v1";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try { return Response.json(await receiveContentSupply(prisma,request),{headers:{"Cache-Control":"no-store"}}); }
  catch(error) { return Response.json({code:error instanceof IntakeError ? error.code : "INTAKE_UNAVAILABLE"},{status:error instanceof IntakeError ? error.status : 503,headers:{"Cache-Control":"no-store"}}); }
}
