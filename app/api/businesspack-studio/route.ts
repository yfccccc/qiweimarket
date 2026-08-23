import { NextResponse } from "next/server";
import { requireAdminIdentity } from "@/lib/auth-mode";
import {
  createStudioCandidate,
  getStudioState,
  initializeLocalStudioProject,
  moveStudioProduction,
  publishStudioRelease,
  runStudioArena,
  StudioCommandError,
  submitStudioReview
} from "@/lib/arena/businesspack-studio-service";

export const dynamic = "force-dynamic";

function errorResponse(error: unknown) {
  const forbidden = error instanceof Error && error.name === "AuthorizationRequiredError";
  const message = forbidden ? "当前账号无访问权限" : error instanceof Error ? error.message : "BusinessPack Studio 操作失败。";
  const code = error instanceof StudioCommandError ? error.code : "STUDIO_COMMAND_FAILED";
  const status = forbidden ? 403 : code === "PROJECT_UNAVAILABLE" ? 404
    : /Concurrent or stale/.test(message) ? 409
      : 400;
  return NextResponse.json({ error: message, code }, { status });
}

function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const requested = new URL(request.url);
  const originUrl = new URL(origin);
  const expectedHost = request.headers.get("host") || requested.host;
  if (originUrl.host !== expectedHost || originUrl.protocol !== requested.protocol) {
    throw new StudioCommandError("INVALID_ORIGIN", "请求来源验证失败，请刷新页面后重试。");
  }
}

export async function GET(request: Request) {
  try {
    const identity = await requireAdminIdentity();
    const projectId = new URL(request.url).searchParams.get("projectId");
    return NextResponse.json(await getStudioState(identity, projectId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const identity = await requireAdminIdentity();
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const command = String(body.command || "");
    let projectId = String(body.projectId || "");
    if (command === "initialize_local_project") {
      const initialized = await initializeLocalStudioProject(identity);
      projectId = initialized.project.id;
    } else if (command === "create_candidate") {
      await createStudioCandidate(identity, {
        projectId,
        name: String(body.name || ""),
        knowledgeRefs: Array.isArray(body.knowledgeRefs) ? body.knowledgeRefs.map(String) : []
      });
    } else if (command === "run_arena") {
      await runStudioArena(identity, { projectId, candidateId: String(body.candidateId || "") });
    } else if (command === "submit_review") {
      const decision = body.decision === "REJECT" ? "REJECT" : body.decision === "APPROVE" ? "APPROVE" : null;
      if (!decision) throw new StudioCommandError("REVIEW_DECISION_REQUIRED", "请选择 APPROVE 或 REJECT。");
      await submitStudioReview(identity, {
        projectId,
        candidateId: String(body.candidateId || ""),
        candidateSnapshotHash: String(body.candidateSnapshotHash || ""),
        arenaRunId: String(body.arenaRunId || ""),
        decision,
        note: String(body.note || "")
      });
    } else if (command === "publish_release") {
      await publishStudioRelease(identity, {
        projectId,
        candidateId: String(body.candidateId || ""),
        arenaRunId: String(body.arenaRunId || ""),
        displayName: String(body.displayName || "")
      });
    } else if (command === "activate_release" || command === "rollback_release") {
      await moveStudioProduction(identity, {
        command: command === "activate_release" ? "activate" : "rollback",
        projectId,
        releaseId: String(body.releaseId || ""),
        expectedPointerRevision: Number(body.expectedPointerRevision),
        reason: String(body.reason || "")
      });
    } else {
      throw new StudioCommandError("UNKNOWN_COMMAND", "不支持的 Studio 操作。");
    }
    return NextResponse.json(await getStudioState(identity, projectId));
  } catch (error) {
    return errorResponse(error);
  }
}
