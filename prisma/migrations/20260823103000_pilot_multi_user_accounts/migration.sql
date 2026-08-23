BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE role NOT IN ('admin', 'sales')
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Unsupported User role exists; migration refused';
  END IF;
END $$;

ALTER TABLE "User"
  ADD COLUMN "passwordHash" TEXT;

ALTER TABLE "User"
  ADD CONSTRAINT "User_role_allowed_check"
  CHECK (role IN ('admin', 'sales'))
  NOT VALID;

ALTER TABLE "User"
  ADD CONSTRAINT "User_passwordHash_format_check"
  CHECK (
    "passwordHash" IS NULL
    OR "passwordHash" ~ '^pbkdf2-sha256\$[0-9]{6,7}\$[A-Za-z0-9_-]{22,}\$[A-Za-z0-9_-]{43}$'
  )
  NOT VALID;

ALTER TABLE "User" VALIDATE CONSTRAINT "User_role_allowed_check";
ALTER TABLE "User" VALIDATE CONSTRAINT "User_passwordHash_format_check";

CREATE INDEX "User_enterpriseId_role_idx"
  ON "User"("enterpriseId", role);

COMMIT;
