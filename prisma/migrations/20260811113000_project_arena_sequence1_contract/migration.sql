-- Sequence 1 is additive and forward-only. Existing BusinessPack rows are not
-- assigned to a Project and none of their business fields are rewritten.

BEGIN;

ALTER TABLE "BusinessPack"
  ADD COLUMN "configJson" JSONB,
  ADD COLUMN "contentHash" TEXT,
  ADD COLUMN "lifecycle" TEXT,
  ADD COLUMN "projectId" TEXT,
  ADD COLUMN "revision" INTEGER;

CREATE TABLE "Project" (
  "id" TEXT NOT NULL,
  "enterpriseId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "activeReleaseId" TEXT,
  "arenaEnabled" BOOLEAN NOT NULL DEFAULT false,
  "releaseEventsJson" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "KnowledgeSource" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "businessPackId" TEXT,
  "name" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "storageRef" TEXT NOT NULL,
  "fileSizeBytes" INTEGER NOT NULL,
  "contentHash" TEXT NOT NULL,
  "normalizedText" TEXT NOT NULL,
  "lifecycle" TEXT NOT NULL DEFAULT 'imported',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "KnowledgeSource_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "KnowledgeSource_fileSizeBytes_check" CHECK ("fileSizeBytes" >= 0)
);

CREATE TABLE "ArenaSuite" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "contentHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArenaSuite_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ArenaSuite_revision_check" CHECK ("revision" > 0)
);

CREATE TABLE "ArenaCase" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "suiteId" TEXT NOT NULL,
  "input" TEXT NOT NULL,
  "syntheticContext" JSONB NOT NULL,
  "expectedIntents" JSONB NOT NULL DEFAULT '[]',
  "forbiddenTerms" JSONB NOT NULL DEFAULT '[]',
  "forbiddenDomains" JSONB NOT NULL DEFAULT '[]',
  "expectedArsenal" JSONB,
  "severity" TEXT NOT NULL DEFAULT 'normal',
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "contentHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArenaCase_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ArenaRun" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "businessPackId" TEXT NOT NULL,
  "businessPackRevision" INTEGER NOT NULL,
  "businessPackHash" TEXT NOT NULL,
  "knowledgeConfigHash" TEXT NOT NULL,
  "suiteId" TEXT NOT NULL,
  "suiteHash" TEXT NOT NULL,
  "caseSetSnapshotJson" JSONB NOT NULL,
  "caseSetHash" TEXT NOT NULL,
  "modelRuntimeSnapshot" JSONB NOT NULL,
  "modelRuntimeHash" TEXT NOT NULL,
  "runStatus" TEXT NOT NULL DEFAULT 'pending',
  "hardGateStatus" TEXT NOT NULL DEFAULT 'pending',
  "passCount" INTEGER NOT NULL DEFAULT 0,
  "acceptableCount" INTEGER NOT NULL DEFAULT 0,
  "needsFixCount" INTEGER NOT NULL DEFAULT 0,
  "blockCount" INTEGER NOT NULL DEFAULT 0,
  "humanDecision" TEXT,
  "reviewer" TEXT,
  "reviewNote" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "ArenaRun_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ArenaRun_businessPackRevision_check" CHECK ("businessPackRevision" > 0),
  CONSTRAINT "ArenaRun_counts_check" CHECK (
    "passCount" >= 0 AND "acceptableCount" >= 0 AND
    "needsFixCount" >= 0 AND "blockCount" >= 0
  )
);

CREATE TABLE "ArenaResult" (
  "id" TEXT NOT NULL,
  "arenaRunId" TEXT NOT NULL,
  "arenaCaseId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "hardGateFailures" JSONB NOT NULL DEFAULT '[]',
  "observedIntents" JSONB NOT NULL DEFAULT '[]',
  "generatedReply" TEXT NOT NULL,
  "recommendedArsenal" JSONB NOT NULL DEFAULT '[]',
  "evaluationJson" JSONB NOT NULL DEFAULT '{}',
  "humanDecision" TEXT,
  "reviewer" TEXT,
  "reviewNote" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArenaResult_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BusinessPackRelease" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "sourceBusinessPackId" TEXT NOT NULL,
  "sourceBusinessPackHash" TEXT NOT NULL,
  "arenaRunId" TEXT,
  "releaseNumber" INTEGER NOT NULL,
  "displayName" TEXT NOT NULL,
  "releaseKind" TEXT NOT NULL DEFAULT 'arena',
  "snapshotJson" JSONB NOT NULL,
  "snapshotHash" TEXT NOT NULL,
  "modelRuntimeSnapshot" JSONB NOT NULL DEFAULT '{}',
  "humanAcceptanceSnapshot" JSONB NOT NULL,
  "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "publishedBy" TEXT NOT NULL,
  CONSTRAINT "BusinessPackRelease_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BusinessPackRelease_releaseNumber_check" CHECK ("releaseNumber" >= 0)
);

CREATE UNIQUE INDEX "Project_activeReleaseId_key" ON "Project"("activeReleaseId");
CREATE INDEX "Project_enterpriseId_arenaEnabled_idx" ON "Project"("enterpriseId", "arenaEnabled");
CREATE UNIQUE INDEX "Project_enterpriseId_key_key" ON "Project"("enterpriseId", "key");
CREATE INDEX "KnowledgeSource_projectId_lifecycle_idx" ON "KnowledgeSource"("projectId", "lifecycle");
CREATE INDEX "KnowledgeSource_businessPackId_idx" ON "KnowledgeSource"("businessPackId");
CREATE UNIQUE INDEX "ArenaSuite_projectId_revision_key" ON "ArenaSuite"("projectId", "revision");
CREATE UNIQUE INDEX "ArenaSuite_id_projectId_key" ON "ArenaSuite"("id", "projectId");
CREATE INDEX "ArenaCase_projectId_suiteId_enabled_idx" ON "ArenaCase"("projectId", "suiteId", "enabled");
CREATE INDEX "ArenaRun_projectId_runStatus_idx" ON "ArenaRun"("projectId", "runStatus");
CREATE INDEX "ArenaRun_businessPackId_businessPackRevision_idx" ON "ArenaRun"("businessPackId", "businessPackRevision");
CREATE INDEX "ArenaResult_arenaRunId_status_idx" ON "ArenaResult"("arenaRunId", "status");
CREATE UNIQUE INDEX "ArenaResult_arenaRunId_arenaCaseId_key" ON "ArenaResult"("arenaRunId", "arenaCaseId");
CREATE UNIQUE INDEX "BusinessPackRelease_arenaRunId_key" ON "BusinessPackRelease"("arenaRunId");
CREATE INDEX "BusinessPackRelease_projectId_publishedAt_idx" ON "BusinessPackRelease"("projectId", "publishedAt");
CREATE UNIQUE INDEX "BusinessPackRelease_projectId_releaseNumber_key" ON "BusinessPackRelease"("projectId", "releaseNumber");
CREATE INDEX "BusinessPack_enterpriseId_lifecycle_idx" ON "BusinessPack"("enterpriseId", "lifecycle");
CREATE UNIQUE INDEX "BusinessPack_projectId_revision_key" ON "BusinessPack"("projectId", "revision");

ALTER TABLE "BusinessPack"
  ADD CONSTRAINT "BusinessPack_candidate_guard_check"
  CHECK (
    "projectId" IS NULL OR
    ("revision" IS NOT NULL AND "revision" > 0 AND "lifecycle" IS NOT NULL AND "lifecycle" <> 'v1_compatibility' AND "enabled" = false)
  );

ALTER TABLE "BusinessPack" ADD CONSTRAINT "BusinessPack_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Project" ADD CONSTRAINT "Project_enterpriseId_fkey"
  FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KnowledgeSource" ADD CONSTRAINT "KnowledgeSource_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KnowledgeSource" ADD CONSTRAINT "KnowledgeSource_businessPackId_fkey"
  FOREIGN KEY ("businessPackId") REFERENCES "BusinessPack"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ArenaSuite" ADD CONSTRAINT "ArenaSuite_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaCase" ADD CONSTRAINT "ArenaCase_suiteId_projectId_fkey"
  FOREIGN KEY ("suiteId", "projectId") REFERENCES "ArenaSuite"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_businessPackId_fkey"
  FOREIGN KEY ("businessPackId") REFERENCES "BusinessPack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_suiteId_projectId_fkey"
  FOREIGN KEY ("suiteId", "projectId") REFERENCES "ArenaSuite"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaResult" ADD CONSTRAINT "ArenaResult_arenaRunId_fkey"
  FOREIGN KEY ("arenaRunId") REFERENCES "ArenaRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaResult" ADD CONSTRAINT "ArenaResult_arenaCaseId_fkey"
  FOREIGN KEY ("arenaCaseId") REFERENCES "ArenaCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_sourceBusinessPackId_fkey"
  FOREIGN KEY ("sourceBusinessPackId") REFERENCES "BusinessPack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_arenaRunId_fkey"
  FOREIGN KEY ("arenaRunId") REFERENCES "ArenaRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Added last because it points back from Project to BusinessPackRelease.
ALTER TABLE "Project" ADD CONSTRAINT "Project_activeReleaseId_fkey"
  FOREIGN KEY ("activeReleaseId") REFERENCES "BusinessPackRelease"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
