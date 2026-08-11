BEGIN;

CREATE FUNCTION "project_arena_reject_immutable_change"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '% evidence is immutable', TG_TABLE_NAME USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "BusinessPackRelease_immutable_guard"
BEFORE UPDATE OR DELETE ON "BusinessPackRelease"
FOR EACH ROW EXECUTE FUNCTION "project_arena_reject_immutable_change"();

CREATE TRIGGER "ArenaResult_immutable_guard"
BEFORE UPDATE OR DELETE ON "ArenaResult"
FOR EACH ROW EXECUTE FUNCTION "project_arena_reject_immutable_change"();

CREATE FUNCTION "project_arena_guard_run_evidence"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'ArenaRun evidence is immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD."humanDecision" IS NULL
     AND NEW."humanDecision" IN ('APPROVE', 'REJECT')
     AND NEW."reviewer" IS NOT NULL AND length(trim(NEW."reviewer")) > 0
     AND NEW."reviewNote" IS NOT NULL AND length(trim(NEW."reviewNote")) > 0
     AND NEW."reviewedAt" IS NOT NULL
     AND (to_jsonb(NEW) - ARRAY['humanDecision','reviewer','reviewNote','reviewedAt'])
       = (to_jsonb(OLD) - ARRAY['humanDecision','reviewer','reviewNote','reviewedAt']) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'ArenaRun evidence is immutable except for its one-time Human Review' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "ArenaRun_evidence_guard"
BEFORE UPDATE OR DELETE ON "ArenaRun"
FOR EACH ROW EXECUTE FUNCTION "project_arena_guard_run_evidence"();

CREATE FUNCTION "project_arena_guard_candidate_evidence"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."projectId" IS NOT NULL AND EXISTS (
    SELECT 1 FROM "ArenaRun" WHERE "businessPackId" = OLD."id"
  ) THEN
    RAISE EXCEPTION 'BusinessPack Candidate pinned by Arena evidence is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER "BusinessPack_candidate_evidence_guard"
BEFORE UPDATE OR DELETE ON "BusinessPack"
FOR EACH ROW EXECUTE FUNCTION "project_arena_guard_candidate_evidence"();

CREATE FUNCTION "project_arena_guard_knowledge_evidence"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."businessPackId" IS NOT NULL AND EXISTS (
    SELECT 1 FROM "ArenaRun" WHERE "businessPackId" = OLD."businessPackId"
  ) THEN
    RAISE EXCEPTION 'KnowledgeSource pinned by Arena evidence is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER "KnowledgeSource_evidence_guard"
BEFORE UPDATE OR DELETE ON "KnowledgeSource"
FOR EACH ROW EXECUTE FUNCTION "project_arena_guard_knowledge_evidence"();

CREATE FUNCTION "project_arena_guard_suite_evidence"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ArenaRun" WHERE "suiteId" = OLD."id") THEN
    RAISE EXCEPTION 'ArenaSuite pinned by Arena evidence is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER "ArenaSuite_evidence_guard"
BEFORE UPDATE OR DELETE ON "ArenaSuite"
FOR EACH ROW EXECUTE FUNCTION "project_arena_guard_suite_evidence"();

CREATE FUNCTION "project_arena_guard_case_evidence"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ArenaRun" WHERE "suiteId" = OLD."suiteId") THEN
    RAISE EXCEPTION 'ArenaCase pinned by Arena evidence is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER "ArenaCase_evidence_guard"
BEFORE UPDATE OR DELETE ON "ArenaCase"
FOR EACH ROW EXECUTE FUNCTION "project_arena_guard_case_evidence"();

COMMIT;
