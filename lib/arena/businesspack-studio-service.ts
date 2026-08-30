import "server-only";

import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthenticationMode, type ApplicationRole } from "@/lib/auth-mode";
import {
  createLocalKnowledgeStoragePolicy,
  listControlledKnowledgeFiles,
  readControlledKnowledgeFile,
  type LocalKnowledgeStoragePolicy
} from "@/lib/arena/knowledge-storage-contract";
import { importV1CompatibilityRelease } from "@/lib/arena/project-arena-repository";
import { authorThinCandidate, verifyThinCandidateIntegrity } from "@/lib/arena/thin-authoring-service";
import {
  createSyntheticArenaSuite,
  executeDeterministicArenaRun,
  loadAndRecomputeTrustedGateReport
} from "@/lib/arena/thin-arena-service";
import {
  activateRelease,
  publishReviewedRelease,
  reviewArenaRun,
  rollbackRelease
} from "@/lib/arena/thin-release-service";
import type { StudioKnowledgeItem, StudioReleaseItem, StudioState } from "@/lib/arena/studio-contract";
import { hashBusinessBrainSnapshot } from "@/lib/arena/canonical-snapshot";
import { validateBusinessBrainSnapshot } from "@/lib/arena/release-contract";

export type StudioIdentity = {
  mode: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: ApplicationRole;
  enterpriseId: string;
  enterpriseName: string;
};

export class StudioCommandError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
  }
}

function studioKnowledgePolicy(): LocalKnowledgeStoragePolicy {
  if (process.env.ARENA_KNOWLEDGE_STORAGE_ROOT) return createLocalKnowledgeStoragePolicy();
  if (getAuthenticationMode() === "test" && process.env.NODE_ENV !== "production") {
    return createLocalKnowledgeStoragePolicy({
      ...process.env,
      ARENA_KNOWLEDGE_STORAGE_ROOT: path.join(process.cwd(), "scripts", "fixtures", "arena")
    });
  }
  return createLocalKnowledgeStoragePolicy();
}

async function scopedProject(identity: StudioIdentity, projectId: string) {
  if (!projectId) throw new StudioCommandError("PROJECT_REQUIRED", "请选择 Project 后再继续。");
  const project = await prisma.project.findFirst({ where: { id: projectId, enterpriseId: identity.enterpriseId } });
  if (!project) throw new StudioCommandError("PROJECT_UNAVAILABLE", "Project 不存在或不在当前企业范围内。");
  return project;
}

function stringArray(value: Prisma.JsonValue | null) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function objectValue(value: Prisma.JsonValue) {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, Prisma.JsonValue> : {};
}

function releaseItem(release: {
  id: string; releaseNumber: number; displayName: string; releaseKind: string; snapshotHash: string;
  publishedAt: Date; publishedBy: string;
}, activeReleaseId: string | null): StudioReleaseItem {
  return {
    id: release.id,
    releaseNumber: release.releaseNumber,
    displayName: release.displayName,
    releaseKind: release.releaseKind,
    snapshotHash: release.snapshotHash,
    publishedAt: release.publishedAt.toISOString(),
    publishedBy: release.publishedBy,
    active: release.id === activeReleaseId
  };
}

function nextStepFor(input: {
  candidate: boolean; arena: boolean; arenaPassed: boolean; review: string; released: boolean;
}) {
  if (!input.candidate) return "下一步：选择知识文件并创建 Candidate。";
  if (!input.arena) return "下一步：运行 10 个合成场景的 Arena 测试。";
  if (!input.arenaPassed) return "当前版本未通过全部发布门槛，不能发布。";
  if (input.review === "NOT_REVIEWED") return "下一步：由当前登录人员完成人工审核。";
  if (input.review === "REJECTED") return "当前版本已被拒绝，请创建新的 Candidate 修订。";
  if (input.review === "STALE") return "审核已失效，需要对当前 Snapshot 重新测试与审核。";
  if (!input.released) return "下一步：显式确认发布不可变 Release。发布不会自动上线。";
  return "Release 已发布；如需切换 Production，请单独确认上线。";
}

async function listKnowledge(policy: LocalKnowledgeStoragePolicy) {
  const items = await listControlledKnowledgeFiles(policy);
  return items.map(({ normalizedText: _normalizedText, readOnly: _readOnly, ...item }) => item);
}

export async function getStudioState(identity: StudioIdentity, requestedProjectId?: string | null): Promise<StudioState> {
  const policy = studioKnowledgePolicy();
  const projects = await prisma.project.findMany({
    where: { enterpriseId: identity.enterpriseId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, key: true, name: true }
  });
  let knowledgePicker: StudioKnowledgeItem[] = [];
  let knowledgeWarning: string | null = null;
  try {
    knowledgePicker = await listKnowledge(policy);
  } catch {
    knowledgeWarning = "受控知识目录当前不可用。请检查服务器端 ARENA_KNOWLEDGE_STORAGE_ROOT 配置。";
  }
  const base = {
    identity: { userId: identity.userId, name: identity.userName, email: identity.userEmail, role: identity.role },
    projects,
    requestedProjectId: requestedProjectId || null,
    knowledgePicker,
    knowledgeWarning
  };
  if (!requestedProjectId) return { ...base, project: null };
  const project = await scopedProject(identity, requestedProjectId);
  const [candidate, releases] = await Promise.all([
    prisma.businessPack.findFirst({
      where: { projectId: project.id, enterpriseId: identity.enterpriseId },
      orderBy: [{ revision: "desc" }, { id: "desc" }],
      include: { knowledgeSources: { orderBy: { id: "asc" } } }
    }),
    prisma.businessPackRelease.findMany({
      where: { projectId: project.id, enterpriseId: identity.enterpriseId },
      orderBy: [{ releaseNumber: "desc" }, { publishedAt: "desc" }]
    })
  ]);
  let snapshotState: "NOT_CREATED" | "CURRENT" | "STALE" | "INVALID" = candidate ? "INVALID" : "NOT_CREATED";
  if (candidate) {
    try {
      await prisma.$transaction(tx => verifyThinCandidateIntegrity(tx, {
        enterpriseId: identity.enterpriseId, projectId: project.id, candidateId: candidate.id
      }));
      snapshotState = "CURRENT";
    } catch {
      try {
        const snapshot = validateBusinessBrainSnapshot(candidate.configJson);
        snapshotState = candidate.contentHash && hashBusinessBrainSnapshot(snapshot) !== candidate.contentHash ? "STALE" : "INVALID";
      } catch {
        snapshotState = "INVALID";
      }
    }
  }
  const latestRun = candidate ? await prisma.arenaRun.findFirst({
    where: { enterpriseId: identity.enterpriseId, projectId: project.id, businessPackId: candidate.id },
    orderBy: { startedAt: "desc" },
    include: { results: { orderBy: { arenaCaseId: "asc" }, include: { arenaCase: true } } }
  }) : null;
  let gateReport: { reportHash: string; allPassed: boolean; gates: Array<{ key: string; status: string }> } | null = null;
  let gateError: string | null = null;
  if (candidate && latestRun) {
    try {
      const gate = await prisma.$transaction(tx => loadAndRecomputeTrustedGateReport(tx, {
        enterpriseId: identity.enterpriseId,
        projectId: project.id,
        candidateId: candidate.id,
        arenaRunId: latestRun.id,
        knowledgePolicy: policy
      }));
      gateReport = {
        reportHash: gate.recomputed.reportHash,
        allPassed: gate.recomputed.evaluatedGates.every(item => item.status === "PASS"),
        gates: gate.recomputed.evaluatedGates.map(item => ({ key: item.key, status: item.status }))
      };
    } catch (error) {
      gateError = error instanceof Error ? error.message : "Trusted GateReport 无法验证";
    }
  }
  const reviewState = !latestRun?.humanDecision
    ? "NOT_REVIEWED"
    : !candidate || latestRun.businessPackHash !== candidate.contentHash || !gateReport
      ? "STALE"
      : latestRun.humanDecision === "APPROVE" ? "APPROVED" : "REJECTED";
  const releaseRows = releases.map(item => releaseItem(item, project.activeReleaseId));
  const released = Boolean(latestRun && releases.some(item => item.arenaRunId === latestRun.id));
  const arenaPassed = Boolean(gateReport?.allPassed && latestRun?.hardGateStatus === "PASS" && latestRun.passCount === 10);
  return {
    ...base,
    project: {
      id: project.id,
      key: project.key,
      name: project.name,
      production: releaseRows.find(item => item.active) ?? null,
      pointerRevision: project.releasePointerRevision,
      candidate: candidate ? {
        id: candidate.id,
        name: candidate.name,
        revision: candidate.revision!,
        enabled: candidate.enabled,
        lifecycle: candidate.lifecycle,
        snapshotHash: candidate.contentHash,
        snapshotState,
        knowledge: candidate.knowledgeSources.map(item => ({
          storageRef: item.storageRef,
          fileName: item.name,
          type: item.type as "md" | "txt",
          fileSizeBytes: item.fileSizeBytes,
          contentHash: item.contentHash,
          preview: item.normalizedText.slice(0, 800)
        }))
      } : null,
      arena: latestRun ? {
        runId: latestRun.id,
        runStatus: latestRun.runStatus,
        hardGateStatus: latestRun.hardGateStatus,
        passCount: latestRun.passCount,
        blockCount: latestRun.blockCount,
        cases: latestRun.results.map(result => {
          const evaluation = objectValue(result.evaluationJson);
          return {
            id: result.id,
            stableKey: result.arenaCase.id,
            input: result.arenaCase.input,
            expectedIntents: stringArray(result.arenaCase.expectedIntents),
            status: result.status,
            observedIntents: stringArray(result.observedIntents),
            generatedReply: result.generatedReply,
            failureReasons: stringArray(result.hardGateFailures),
            resultIdentity: String(evaluation.resultIdentity || "")
          };
        }),
        gateReport,
        gateError
      } : null,
      review: {
        state: reviewState,
        reviewer: latestRun?.reviewer ?? null,
        note: latestRun?.reviewNote ?? null,
        reviewedAt: latestRun?.reviewedAt?.toISOString() ?? null
      },
      releases: releaseRows,
      publishEligible: reviewState === "APPROVED" && arenaPassed && !released,
      nextStep: nextStepFor({ candidate: Boolean(candidate), arena: Boolean(latestRun), arenaPassed, review: reviewState, released })
    }
  };
}

async function testOnlyStudioFixture() {
  if (getAuthenticationMode() !== "test" || process.env.NODE_ENV === "production") {
    throw new StudioCommandError("STUDIO_TEST_HARNESS_ONLY", "当前 Studio Candidate 与 Arena 仅开放于隔离测试环境。");
  }
  const { createOriginalMaterialsPilotFixture } = await import("@/scripts/fixtures/arena/original-materials-pilot");
  return createOriginalMaterialsPilotFixture();
}

async function intentRulesFromFixture() {
  const fixture = await testOnlyStudioFixture();
  const rules: Record<string, string[]> = {};
  for (const item of fixture.cases) {
    for (const intent of item.expectedIntents) rules[intent] = [...new Set([...(rules[intent] ?? []), item.input])];
  }
  return { fixture, rules };
}

export async function initializeLocalStudioProject(identity: StudioIdentity) {
  if (getAuthenticationMode() !== "test" || process.env.NODE_ENV === "production") {
    throw new StudioCommandError("TEST_ONLY", "本地测试 Project 初始化仅在 test auth 环境可用。");
  }
  return importV1CompatibilityRelease(prisma, {
    enterpriseId: identity.enterpriseId,
    sourceBusinessPackId: "bp-sales-sample",
    projectId: "studio-original-materials",
    projectKey: "studio-original-materials",
    projectName: "原配精材销售助手｜Studio 测试 Project",
    actor: identity.userEmail,
    reason: "管理员显式初始化 BusinessPack Studio 本地验收 Project",
    activate: true
  });
}

export async function createStudioCandidate(identity: StudioIdentity, input: {
  projectId: string; name: string; knowledgeRefs: string[];
}) {
  const { rules } = await intentRulesFromFixture();
  const project = await scopedProject(identity, input.projectId);
  const refs = [...new Set(input.knowledgeRefs.filter(item => typeof item === "string" && item.trim()).map(item => item.trim()))];
  if (refs.length === 0 || refs.length > 20) throw new StudioCommandError("KNOWLEDGE_REQUIRED", "请选择 1 至 20 个受控知识文件。");
  const policy = studioKnowledgePolicy();
  const prepared = await Promise.all(refs.map(ref => readControlledKnowledgeFile(ref, policy)));
  const maxRevision = await prisma.businessPack.aggregate({
    where: { projectId: project.id, enterpriseId: identity.enterpriseId }, _max: { revision: true }
  });
  const revision = (maxRevision._max.revision ?? 0) + 1;
  const candidateId = `${project.id}-candidate-r${revision}`;
  return prisma.$transaction(tx => authorThinCandidate(tx, {
    id: candidateId,
    enterpriseId: identity.enterpriseId,
    projectId: project.id,
    revision,
    name: input.name.trim() || `Candidate R${revision}`,
    productionBusinessPackId: "bp-sales-sample",
    knowledge: prepared.map((item, index) => ({
      ...item,
      id: `${candidateId}-knowledge-${String(index + 1).padStart(2, "0")}`,
      name: item.fileName
    })),
    intentRules: rules,
    behaviorAllowlist: ["advisor-analysis", "advisor-reply", "arsenal-recommendation"],
    bindingRevision: revision
  }));
}

export async function runStudioArena(identity: StudioIdentity, input: { projectId: string; candidateId: string }) {
  const { fixture } = await intentRulesFromFixture();
  const project = await scopedProject(identity, input.projectId);
  const candidate = await prisma.businessPack.findFirst({
    where: { id: input.candidateId, projectId: project.id, enterpriseId: identity.enterpriseId }
  });
  if (!candidate) throw new StudioCommandError("CANDIDATE_UNAVAILABLE", "Candidate 不存在或不在当前 Project 范围内。");
  const policy = studioKnowledgePolicy();
  return prisma.$transaction(async tx => {
    let suite = await tx.arenaSuite.findFirst({
      where: { projectId: project.id, enterpriseId: identity.enterpriseId },
      orderBy: { revision: "desc" }
    });
    if (!suite) {
      const created = await createSyntheticArenaSuite(tx, {
        id: `${project.id}-canonical-suite-r1`,
        enterpriseId: identity.enterpriseId,
        projectId: project.id,
        name: "原配精材 10-case 合成验收套件",
        revision: 1,
        cases: fixture.cases.map(item => ({ ...item, id: `${project.id}-${item.id}` }))
      });
      suite = created.suite;
    }
    return executeDeterministicArenaRun(tx, {
      id: `studio-run-${randomUUID()}`,
      enterpriseId: identity.enterpriseId,
      projectId: project.id,
      candidateId: candidate.id,
      suiteId: suite.id,
      runtimeConfig: { engine: "rules-v1", temperature: 0, studioSequence: 3 },
      knowledgePolicy: policy
    });
  }, { timeout: 120000 });
}

export async function submitStudioReview(identity: StudioIdentity, input: {
  projectId: string; candidateId: string; candidateSnapshotHash: string; arenaRunId: string;
  decision: "APPROVE" | "REJECT"; note: string;
}) {
  await scopedProject(identity, input.projectId);
  if (!input.note.trim()) throw new StudioCommandError("REVIEW_NOTE_REQUIRED", "请填写审核说明。");
  return prisma.$transaction(tx => reviewArenaRun(tx, {
    ...input,
    enterpriseId: identity.enterpriseId,
    reviewer: `${identity.userName} <${identity.userEmail}>`,
    note: input.note.trim()
  }));
}

export async function publishStudioRelease(identity: StudioIdentity, input: {
  projectId: string; candidateId: string; arenaRunId: string; displayName?: string;
}) {
  const project = await scopedProject(identity, input.projectId);
  const maxRelease = await prisma.businessPackRelease.aggregate({
    where: { projectId: project.id, enterpriseId: identity.enterpriseId }, _max: { releaseNumber: true }
  });
  const releaseNumber = Math.max(1, (maxRelease._max.releaseNumber ?? 0) + 1);
  return publishReviewedRelease(prisma, {
    id: `studio-release-${randomUUID()}`,
    enterpriseId: identity.enterpriseId,
    projectId: project.id,
    candidateId: input.candidateId,
    arenaRunId: input.arenaRunId,
    releaseNumber,
    displayName: input.displayName?.trim() || `Arena Release R${releaseNumber}`,
    publishedBy: `${identity.userName} <${identity.userEmail}>`,
    knowledgePolicy: studioKnowledgePolicy()
  });
}

export async function moveStudioProduction(identity: StudioIdentity, input: {
  command: "activate" | "rollback"; projectId: string; releaseId: string;
  expectedPointerRevision: number; reason: string;
}) {
  await scopedProject(identity, input.projectId);
  if (!Number.isSafeInteger(input.expectedPointerRevision) || input.expectedPointerRevision < 0) {
    throw new StudioCommandError("POINTER_REVISION_REQUIRED", "Production 指针版本无效，请刷新后重试。");
  }
  if (!input.reason.trim()) throw new StudioCommandError("REASON_REQUIRED", "请填写上线或回退原因。");
  const change = input.command === "activate" ? activateRelease : rollbackRelease;
  return prisma.$transaction(tx => change(tx, {
    enterpriseId: identity.enterpriseId,
    projectId: input.projectId,
    releaseId: input.releaseId,
    expectedPointerRevision: input.expectedPointerRevision,
    actor: `${identity.userName} <${identity.userEmail}>`,
    reason: input.reason.trim()
  }));
}
