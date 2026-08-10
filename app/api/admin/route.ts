import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminIdentity } from "@/lib/auth-mode";

const enterpriseId = "enterprise-local";

async function requireAdminOrForbidden() {
  try {
    return await requireAdminIdentity();
  } catch (error) {
    if (error instanceof Error && /Administrator identity is required/.test(error.message)) {
      return NextResponse.json({ error: "Administrator identity is required" }, { status: 403 });
    }
    throw error;
  }
}

export async function GET() {
  const forbidden = await requireAdminOrForbidden();
  if (forbidden instanceof NextResponse) return forbidden;
  const [arsenal, phrases, stages, actions] = await Promise.all([
    prisma.arsenalItem.findMany({ where: { enterpriseId }, orderBy: { title: "asc" } }),
    prisma.replyPhrase.findMany({ where: { enterpriseId }, orderBy: { title: "asc" } }),
    prisma.stageOption.findMany({ where: { enterpriseId }, orderBy: { label: "asc" } }),
    prisma.actionOption.findMany({ where: { enterpriseId }, orderBy: { label: "asc" } })
  ]);
  return NextResponse.json({ arsenal, phrases, stages, actions });
}

export async function POST(request: Request) {
  const forbidden = await requireAdminOrForbidden();
  if (forbidden instanceof NextResponse) return forbidden;
  const body = await request.json();
  const title = String(body.title || "新条目");
  if (body.kind === "arsenal") return NextResponse.json(await prisma.arsenalItem.create({ data: { enterpriseId, businessPackId: "bp-local-default", title, category: String(body.category || "new"), description: String(body.description || ""), script: String(body.script || ""), status: "published" } }));
  if (body.kind === "phrase") return NextResponse.json(await prisma.replyPhrase.create({ data: { enterpriseId, businessPackId: "bp-local-default", title, content: String(body.content || "") } }));
  if (body.kind === "stage") return NextResponse.json(await prisma.stageOption.create({ data: { enterpriseId, value: String(body.value || `stage-${Date.now()}`), label: title } }));
  if (body.kind === "action") return NextResponse.json(await prisma.actionOption.create({ data: { enterpriseId, value: String(body.value || `action-${Date.now()}`), label: title } }));
  return NextResponse.json({ error: "不支持的维护类型" }, { status: 400 });
}

export async function PATCH(request: Request) {
  const forbidden = await requireAdminOrForbidden();
  if (forbidden instanceof NextResponse) return forbidden;
  const body = await request.json();
  const enabled = Boolean(body.enabled);
  if (body.kind === "arsenal") return NextResponse.json(await prisma.arsenalItem.update({ where: { id: String(body.id) }, data: { title: String(body.title), status: enabled ? "published" : "disabled" } }));
  if (body.kind === "phrase") return NextResponse.json(await prisma.replyPhrase.update({ where: { id: String(body.id) }, data: { title: String(body.title), enabled } }));
  if (body.kind === "stage") return NextResponse.json(await prisma.stageOption.update({ where: { id: String(body.id) }, data: { label: String(body.title), enabled } }));
  if (body.kind === "action") return NextResponse.json(await prisma.actionOption.update({ where: { id: String(body.id) }, data: { label: String(body.title), enabled } }));
  return NextResponse.json({ error: "不支持的维护类型" }, { status: 400 });
}
