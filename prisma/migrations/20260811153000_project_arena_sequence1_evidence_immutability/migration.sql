-- Close the final Sequence 1 evidence boundaries:
-- 1. an ArenaResult must use a Case from its Run's exact Suite;
-- 2. pinned Candidate/Suite/Run/Release identity cannot be cascade-rewritten.

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ArenaResult") THEN
    RAISE EXCEPTION 'ArenaResult Suite hardening refuses implicit backfill; existing rows require manual audit';
  END IF;
END
$$;

ALTER TABLE "ArenaCase" DROP CONSTRAINT "ArenaCase_suiteId_projectId_enterpriseId_fkey";
ALTER TABLE "ArenaResult" DROP CONSTRAINT "ArenaResult_arenaCaseId_projectId_enterpriseId_fkey";
ALTER TABLE "ArenaResult" DROP CONSTRAINT "ArenaResult_arenaRunId_projectId_enterpriseId_fkey";
ALTER TABLE "ArenaRun" DROP CONSTRAINT "ArenaRun_businessPackId_projectId_enterpriseId_businessPac_fkey";
ALTER TABLE "ArenaRun" DROP CONSTRAINT "ArenaRun_projectId_enterpriseId_fkey";
ALTER TABLE "ArenaRun" DROP CONSTRAINT "ArenaRun_suiteId_projectId_enterpriseId_suiteHash_fkey";
ALTER TABLE "ArenaSuite" DROP CONSTRAINT "ArenaSuite_projectId_enterpriseId_fkey";
ALTER TABLE "BusinessPack" DROP CONSTRAINT "BusinessPack_projectId_enterpriseId_fkey";
ALTER TABLE "BusinessPackRelease" DROP CONSTRAINT "BusinessPackRelease_arenaRunId_projectId_enterpriseId_cand_fkey";
ALTER TABLE "BusinessPackRelease" DROP CONSTRAINT "BusinessPackRelease_projectId_enterpriseId_fkey";
ALTER TABLE "BusinessPackRelease" DROP CONSTRAINT "BusinessPackRelease_sourceBusinessPackId_sourceBusinessPac_fkey";
ALTER TABLE "KnowledgeSource" DROP CONSTRAINT "KnowledgeSource_businessPackId_projectId_enterpriseId_fkey";
ALTER TABLE "KnowledgeSource" DROP CONSTRAINT "KnowledgeSource_projectId_enterpriseId_fkey";
ALTER TABLE "Project" DROP CONSTRAINT "Project_activeReleaseId_id_enterpriseId_fkey";

ALTER TABLE "ArenaResult" ADD COLUMN "suiteId" TEXT NOT NULL;

CREATE UNIQUE INDEX "ArenaCase_id_projectId_enterpriseId_suiteId_key"
  ON "ArenaCase"("id", "projectId", "enterpriseId", "suiteId");
CREATE UNIQUE INDEX "ArenaRun_id_projectId_enterpriseId_suiteId_key"
  ON "ArenaRun"("id", "projectId", "enterpriseId", "suiteId");

ALTER TABLE "BusinessPack" ADD CONSTRAINT "BusinessPack_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Project" ADD CONSTRAINT "Project_activeReleaseId_id_enterpriseId_fkey"
  FOREIGN KEY ("activeReleaseId", "id", "enterpriseId") REFERENCES "BusinessPackRelease"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "KnowledgeSource" ADD CONSTRAINT "KnowledgeSource_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "KnowledgeSource" ADD CONSTRAINT "KnowledgeSource_businessPackId_projectId_enterpriseId_fkey"
  FOREIGN KEY ("businessPackId", "projectId", "enterpriseId") REFERENCES "BusinessPack"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ArenaSuite" ADD CONSTRAINT "ArenaSuite_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ArenaCase" ADD CONSTRAINT "ArenaCase_suiteId_projectId_enterpriseId_fkey"
  FOREIGN KEY ("suiteId", "projectId", "enterpriseId") REFERENCES "ArenaSuite"("id", "projectId", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_businessPackId_projectId_enterpriseId_businessPac_fkey"
  FOREIGN KEY ("businessPackId", "projectId", "enterpriseId", "businessPackRevision", "businessPackHash")
  REFERENCES "BusinessPack"("id", "projectId", "enterpriseId", "revision", "contentHash") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_suiteId_projectId_enterpriseId_suiteHash_fkey"
  FOREIGN KEY ("suiteId", "projectId", "enterpriseId", "suiteHash")
  REFERENCES "ArenaSuite"("id", "projectId", "enterpriseId", "contentHash") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ArenaResult" ADD CONSTRAINT "ArenaResult_arenaRunId_projectId_enterpriseId_suiteId_fkey"
  FOREIGN KEY ("arenaRunId", "projectId", "enterpriseId", "suiteId")
  REFERENCES "ArenaRun"("id", "projectId", "enterpriseId", "suiteId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ArenaResult" ADD CONSTRAINT "ArenaResult_arenaCaseId_projectId_enterpriseId_suiteId_fkey"
  FOREIGN KEY ("arenaCaseId", "projectId", "enterpriseId", "suiteId")
  REFERENCES "ArenaCase"("id", "projectId", "enterpriseId", "suiteId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_projectId_enterpriseId_fkey"
  FOREIGN KEY ("projectId", "enterpriseId") REFERENCES "Project"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_sourceBusinessPackId_sourceBusinessPac_fkey"
  FOREIGN KEY ("sourceBusinessPackId", "sourceBusinessPackEnterpriseId") REFERENCES "BusinessPack"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "BusinessPackRelease" ADD CONSTRAINT "BusinessPackRelease_arenaRunId_projectId_enterpriseId_cand_fkey"
  FOREIGN KEY ("arenaRunId", "projectId", "enterpriseId", "candidateBusinessPackId", "candidateBusinessPackRevision", "candidateBusinessPackHash")
  REFERENCES "ArenaRun"("id", "projectId", "enterpriseId", "businessPackId", "businessPackRevision", "businessPackHash") ON DELETE RESTRICT ON UPDATE RESTRICT;

COMMIT;
