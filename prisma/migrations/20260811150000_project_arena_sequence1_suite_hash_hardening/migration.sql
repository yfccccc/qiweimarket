-- Pin every ArenaRun to the exact same-Project ArenaSuite content hash.
-- No rows are rewritten and no implicit backfill is permitted.

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ArenaSuite") OR EXISTS (SELECT 1 FROM "ArenaRun") THEN
    RAISE EXCEPTION 'Suite hash hardening requires empty Sequence 1 ArenaSuite/ArenaRun tables; no automatic backfill is permitted';
  END IF;
END
$$;

ALTER TABLE "ArenaRun" DROP CONSTRAINT "ArenaRun_suiteId_projectId_enterpriseId_fkey";

CREATE UNIQUE INDEX "ArenaSuite_id_projectId_enterpriseId_contentHash_key"
  ON "ArenaSuite"("id", "projectId", "enterpriseId", "contentHash");

ALTER TABLE "ArenaRun" ADD CONSTRAINT "ArenaRun_suiteId_projectId_enterpriseId_suiteHash_fkey"
  FOREIGN KEY ("suiteId", "projectId", "enterpriseId", "suiteHash")
  REFERENCES "ArenaSuite"("id", "projectId", "enterpriseId", "contentHash")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
