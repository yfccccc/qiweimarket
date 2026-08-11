-- Sequence 1 isolation hardening. This migration replaces single-column
-- relations with composite Project/enterprise contracts. It never backfills
-- or rewrites MarketClaw V1 business data.

BEGIN;

-- The first Sequence 1 migration did not create any Arena rows. Fail closed
-- instead of inventing a backfill if this assumption is ever false.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Project")
    OR EXISTS (SELECT 1 FROM "KnowledgeSource")
    OR EXISTS (SELECT 1 FROM "ArenaSuite")
    OR EXISTS (SELECT 1 FROM "ArenaCase")
    OR EXISTS (SELECT 1 FROM "ArenaRun")
    OR EXISTS (SELECT 1 FROM "ArenaResult")
    OR EXISTS (SELECT 1 FROM "BusinessPackRelease")
    OR EXISTS (SELECT 1 FROM "BusinessPack" WHERE "projectId" IS NOT NULL)
  THEN
    RAISE EXCEPTION 'Sequence 1 isolation hardening requires empty Arena tables and no Project Candidate rows; no automatic backfill is permitted';
  END IF;
END
$$;

ALTER TABLE "ArenaCase" DROP CONSTRAINT "ArenaCase_suiteId_projectId_fkey";
ALTER TABLE "ArenaResult" DROP CONSTRAINT "ArenaResult_arenaCaseId_fkey";
ALTER TABLE "ArenaResult" DROP CONSTRAINT "ArenaResult_arenaRunId_fkey";
ALTER TABLE "ArenaRun" DROP CONSTRAINT "ArenaRun_businessPackId_fkey";
ALTER TABLE "ArenaRun" DROP CONSTRAINT "ArenaRun_projectId_fkey";
ALTER TABLE "ArenaRun" DROP CONSTRAINT "ArenaRun_suiteId_projectId_fkey";
ALTER TABLE "ArenaSuite" DROP CONSTRAINT "ArenaSuite_projectId_fkey";
ALTER TABLE "BusinessPack" DROP CONSTRAINT "BusinessPack_projectId_fkey";
ALTER TABLE "BusinessPackRelease" DROP CONSTRAINT "BusinessPackRelease_arenaRunId_fkey";
ALTER TABLE "BusinessPackRelease" DROP CONSTRAINT "BusinessPackRelease_projectId_fkey";
ALTER TABLE "BusinessPackRelease" DROP CONSTRAINT "BusinessPackRelease_sourceBusinessPackId_fkey";
ALTER TABLE "KnowledgeSource" DROP CONSTRAINT "KnowledgeSource_businessPackId_fkey";
ALTER TABLE "KnowledgeSource" DROP CONSTRAINT "KnowledgeSource_projectId_fkey";
ALTER TABLE "Project" DROP CONSTRAINT "Project_activeReleaseId_fkey";

DROP INDEX "ArenaSuite_id_projectId_key";

ALTER TABLE "ArenaCase" ADD COLUMN "enterpriseId" TEXT NOT NULL;
ALTER TABLE "ArenaResult"
  ADD COLUMN "enterpriseId" TEXT NOT NULL,
  ADD COLUMN "projectId" TEXT NOT NULL;
ALTER TABLE "ArenaRun" ADD COLUMN "enterpriseId" TEXT NOT NULL;
ALTER TABLE "ArenaSuite" ADD COLUMN "enterpriseId" TEXT NOT NULL;
ALTER TABLE "BusinessPackRelease"
  ADD COLUMN "candidateBusinessPackHash" TEXT,
  ADD COLUMN "candidateBusinessPackId" TEXT,
  ADD COLUMN "candidateBusinessPackRevision" INTEGER,
  ADD COLUMN "enterpriseId" TEXT NOT NULL,
  ADD COLUMN "sourceBusinessPackEnterpriseId" TEXT NOT NULL;
ALTER TABLE "KnowledgeSource" ADD COLUMN "enterpriseId" TEXT NOT NULL;
ALTER TABLE "Project" ADD COLUMN "releasePointerRevision" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "ArenaCase_id_projectId_enterpriseId_key"
  ON "ArenaCase"("id", "projectId", "enterpriseId");
CREATE UNIQUE INDEX "ArenaRun_id_projectId_enterpriseId_key"
  ON "ArenaRun"("id", "projectId", "enterpriseId");
CREATE UNIQUE INDEX "ArenaRun_id_projectId_enterpriseId_businessPackId_businessP_key"
  ON "ArenaRun"("id", "projectId", "enterpriseId", "businessPackId", "businessPackRevision", "businessPackHash");
CREATE UNIQUE INDEX "ArenaSuite_id_projectId_enterpriseId_key"
  ON "ArenaSuite"("id", "projectId", "enterpriseId");
CREATE UNIQUE INDEX "BusinessPack_id_enterpriseId_key"
  ON "BusinessPack"("id", "enterpriseId");
CREATE UNIQUE INDEX "BusinessPack_id_projectId_enterpriseId_key"
  ON "BusinessPack"("id", "projectId", "enterpriseId");
CREATE UNIQUE INDEX "BusinessPack_id_projectId_enterpriseId_revision_contentHash_key"
  ON "BusinessPack"("id", "projectId", "enterpriseId", "revision", "contentHash");
CREATE UNIQUE INDEX "BusinessPackRelease_id_projectId_enterpriseId_key"
  ON "BusinessPackRelease"("id", "projectId", "enterpriseId");
CREATE UNIQUE INDEX "BusinessPackRelease_arenaRunId_projectId_enterpriseId_candi_key"
  ON "BusinessPackRelease"("arenaRunId", "projectId", "enterpriseId", "candidateBusinessPackId", "candidateBusinessPackRevision", "candidateBusinessPackHash");
CREATE UNIQUE INDEX "Project_id_enterpriseId_key"
  ON "Project"("id", "enterpriseId");
CREATE UNIQUE INDEX "Project_activeReleaseId_id_enterpriseId_key"
  ON "Project"("activeReleaseId", "id", "enterpriseId");

ALTER TABLE "BusinessPack" ADD CONSTRAINT "BusinessPack_shape_guard_check"
  CHECK (
    (
      "projectId" IS NULL
      AND "revision" IS NULL
      AND "lifecycle" IS NULL
      AND "configJson" IS NULL
      AND "contentHash" IS NULL
    )
    OR
    (
      "projectId" IS NOT NULL
      AND "revision" IS NOT NULL AND "revision" > 0
      AND "lifecycle" IS NOT NULL AND length(trim("lifecycle")) > 0
      AND "lifecycle" <> 'v1_compatibility'
      AND "configJson" IS NOT NULL
      AND "contentHash" IS NOT NULL
      AND "contentHash" ~ '^[0-9a-f]{64}$'
      AND "enabled" = false
    )
  );

ALTER TABLE "Project" ADD CONSTRAINT "Project_release_pointer_guard_check"
  CHECK (
    "releasePointerRevision" >= 0
    AND ("activeReleaseId" IS NULL OR "arenaEnabled" = true)
  );

ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_source_shape_guard_check"
  CHECK (
    "sourceBusinessPackEnterpriseId" = "enterpriseId"
    AND "snapshotHash" ~ '^[0-9a-f]{64}$'
    AND (
      (
        "releaseKind" = 'v1_compatibility'
        AND "releaseNumber" = 0
        AND "arenaRunId" IS NULL
        AND "candidateBusinessPackId" IS NULL
        AND "candidateBusinessPackRevision" IS NULL
        AND "candidateBusinessPackHash" IS NULL
      )
      OR
      (
        "releaseKind" = 'arena'
        AND "releaseNumber" > 0
        AND "arenaRunId" IS NOT NULL
        AND "candidateBusinessPackId" = "sourceBusinessPackId"
        AND "candidateBusinessPackRevision" IS NOT NULL
        AND "candidateBusinessPackHash" = "sourceBusinessPackHash"
      )
    )
  );

ALTER TABLE "BusinessPack" ADD CONSTRAINT "BusinessPack_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Project" ADD CONSTRAINT "Project_activeReleaseId_id_enterpriseId_fkey"
  FOREIGN KEY ("activeReleaseId", "id", "enterpriseId") REFERENCES "BusinessPackRelease"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KnowledgeSource" ADD CONSTRAINT "KnowledgeSource_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KnowledgeSource" ADD CONSTRAINT "KnowledgeSource_businessPackId_projectId_enterpriseId_fkey"
  FOREIGN KEY ("businessPackId", "projectId", "enterpriseId") REFERENCES "BusinessPack"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaSuite" ADD CONSTRAINT "ArenaSuite_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaCase" ADD CONSTRAINT "ArenaCase_suiteId_projectId_enterpriseId_fkey"
  FOREIGN KEY ("suiteId", "projectId", "enterpriseId") REFERENCES "ArenaSuite"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_businessPackId_projectId_enterpriseId_businessPac_fkey"
  FOREIGN KEY ("businessPackId", "projectId", "enterpriseId", "businessPackRevision", "businessPackHash")
  REFERENCES "BusinessPack"("id", "projectId", "enterpriseId", "revision", "contentHash") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_suiteId_projectId_enterpriseId_fkey"
  FOREIGN KEY ("suiteId", "projectId", "enterpriseId") REFERENCES "ArenaSuite"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaResult" ADD CONSTRAINT "ArenaResult_arenaRunId_projectId_enterpriseId_fkey"
  FOREIGN KEY ("arenaRunId", "projectId", "enterpriseId") REFERENCES "ArenaRun"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArenaResult" ADD CONSTRAINT "ArenaResult_arenaCaseId_projectId_enterpriseId_fkey"
  FOREIGN KEY ("arenaCaseId", "projectId", "enterpriseId") REFERENCES "ArenaCase"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_sourceBusinessPackId_sourceBusinessPac_fkey"
  FOREIGN KEY ("sourceBusinessPackId", "sourceBusinessPackEnterpriseId") REFERENCES "BusinessPack"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_arenaRunId_projectId_enterpriseId_cand_fkey"
  FOREIGN KEY ("arenaRunId", "projectId", "enterpriseId", "candidateBusinessPackId", "candidateBusinessPackRevision", "candidateBusinessPackHash")
  REFERENCES "ArenaRun"("id", "projectId", "enterpriseId", "businessPackId", "businessPackRevision", "businessPackHash") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
