import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminIdentity } from "@/lib/auth-mode";
import { v1RuntimeDiagnostic } from "@/lib/ai/v1-runtime-diagnostic";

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
  const identity = await requireAdminOrForbidden();
  if (identity instanceof NextResponse) return identity;
  const enterpriseId = identity.enterpriseId;
  const [arsenal, phrases, stages, actions] = await Promise.all([
    prisma.arsenalItem.findMany({ where: { enterpriseId }, orderBy: { title: "asc" } }),
    prisma.replyPhrase.findMany({ where: { enterpriseId }, orderBy: { title: "asc" } }),
    prisma.stageOption.findMany({ where: { enterpriseId }, orderBy: { label: "asc" } }),
    prisma.actionOption.findMany({ where: { enterpriseId }, orderBy: { label: "asc" } })
  ]);
  return NextResponse.json({ arsenal, phrases, stages, actions, runtime: v1RuntimeDiagnostic() });
}

export async function POST(request: Request) {
  const identity = await requireAdminOrForbidden();
  if (identity instanceof NextResponse) return identity;
  const enterpriseId = identity.enterpriseId;
  const body = await request.json();
  const title = String(body.title || "新条目");
  if (body.kind === "arsenal" || body.kind === "phrase") {
    const requestedBusinessPackId = String(body.businessPackId || "");
    const businessPack = await prisma.businessPack.findFirst({
      where: requestedBusinessPackId
        ? { id: requestedBusinessPackId, enterpriseId, enabled: true }
        : { enterpriseId, enabled: true },
      orderBy: { id: "asc" },
      select: { id: true }
    });
    if (!businessPack) return NextResponse.json({ error: "业务包不存在或不可访问" }, { status: 400 });
    if (body.kind === "arsenal") return NextResponse.json(await prisma.arsenalItem.create({ data: { enterpriseId, businessPackId: businessPack.id, title, category: String(body.category || "new"), description: String(body.description || ""), script: String(body.script || ""), status: "published" } }));
    return NextResponse.json(await prisma.replyPhrase.create({ data: { enterpriseId, businessPackId: businessPack.id, title, content: String(body.content || "") } }));
  }
  if (body.kind === "stage") return NextResponse.json(await prisma.stageOption.create({ data: { enterpriseId, value: String(body.value || `stage-${Date.now()}`), label: title } }));
  if (body.kind === "action") return NextResponse.json(await prisma.actionOption.create({ data: { enterpriseId, value: String(body.value || `action-${Date.now()}`), label: title } }));
  return NextResponse.json({ error: "不支持的维护类型" }, { status: 400 });
}

export async function PATCH(request: Request) {
  const identity = await requireAdminOrForbidden();
  if (identity instanceof NextResponse) return identity;
  const enterpriseId = identity.enterpriseId;
  const body = await request.json();
  const enabled = Boolean(body.enabled);
  const id = String(body.id || "");
  if (body.kind === "arsenal") {
    const owned = await prisma.arsenalItem.findFirst({ where: { id, enterpriseId }, select: { id: true } });
    if (!owned) return NextResponse.json({ error: "条目不存在或不可访问" }, { status: 404 });
    return NextResponse.json(await prisma.arsenalItem.update({ where: { id: owned.id }, data: { title: String(body.title), status: enabled ? "published" : "disabled" } }));
  }
  if (body.kind === "phrase") {
    const owned = await prisma.replyPhrase.findFirst({ where: { id, enterpriseId }, select: { id: true } });
    if (!owned) return NextResponse.json({ error: "条目不存在或不可访问" }, { status: 404 });
    return NextResponse.json(await prisma.replyPhrase.update({ where: { id: owned.id }, data: { title: String(body.title), enabled } }));
  }
  if (body.kind === "stage") {
    const owned = await prisma.stageOption.findFirst({ where: { id, enterpriseId }, select: { id: true } });
    if (!owned) return NextResponse.json({ error: "条目不存在或不可访问" }, { status: 404 });
    return NextResponse.json(await prisma.stageOption.update({ where: { id: owned.id }, data: { label: String(body.title), enabled } }));
  }
  if (body.kind === "action") {
    const owned = await prisma.actionOption.findFirst({ where: { id, enterpriseId }, select: { id: true } });
    if (!owned) return NextResponse.json({ error: "条目不存在或不可访问" }, { status: 404 });
    return NextResponse.json(await prisma.actionOption.update({ where: { id: owned.id }, data: { label: String(body.title), enabled } }));
  }
  return NextResponse.json({ error: "不支持的维护类型" }, { status: 400 });
}
