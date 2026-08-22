BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Customer" AS customer
    JOIN "BusinessPack" AS pack ON pack."id" = customer."businessPackId"
    WHERE customer."enterpriseId" <> pack."enterpriseId"
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Customer/BusinessPack tenant mismatch exists; migration refused';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "ArsenalItem" AS item
    JOIN "BusinessPack" AS pack ON pack."id" = item."businessPackId"
    WHERE item."enterpriseId" <> pack."enterpriseId"
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'ArsenalItem/BusinessPack tenant mismatch exists; migration refused';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "ReplyPhrase" AS phrase
    JOIN "BusinessPack" AS pack ON pack."id" = phrase."businessPackId"
    WHERE phrase."enterpriseId" <> pack."enterpriseId"
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'ReplyPhrase/BusinessPack tenant mismatch exists; migration refused';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "BattleRecord" AS record
    JOIN "Customer" AS customer ON customer."id" = record."customerId"
    WHERE record."businessPackId" <> customer."businessPackId"
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'BattleRecord/Customer BusinessPack mismatch exists; migration refused';
  END IF;
END $$;

ALTER TABLE "Customer" DROP CONSTRAINT "Customer_businessPackId_fkey";
ALTER TABLE "ArsenalItem" DROP CONSTRAINT "ArsenalItem_businessPackId_fkey";
ALTER TABLE "ReplyPhrase" DROP CONSTRAINT "ReplyPhrase_businessPackId_fkey";
ALTER TABLE "BattleRecord" DROP CONSTRAINT "BattleRecord_customerId_fkey";

CREATE UNIQUE INDEX "Customer_id_businessPackId_key"
  ON "Customer"("id", "businessPackId");
CREATE INDEX "Customer_businessPackId_enterpriseId_idx"
  ON "Customer"("businessPackId", "enterpriseId");
CREATE INDEX "ArsenalItem_businessPackId_enterpriseId_idx"
  ON "ArsenalItem"("businessPackId", "enterpriseId");
CREATE INDEX "ReplyPhrase_businessPackId_enterpriseId_idx"
  ON "ReplyPhrase"("businessPackId", "enterpriseId");
CREATE INDEX "BattleRecord_customerId_businessPackId_idx"
  ON "BattleRecord"("customerId", "businessPackId");

ALTER TABLE "Customer"
  ADD CONSTRAINT "Customer_businessPackId_enterpriseId_fkey"
  FOREIGN KEY ("businessPackId", "enterpriseId")
  REFERENCES "BusinessPack"("id", "enterpriseId")
  ON DELETE RESTRICT ON UPDATE RESTRICT
  NOT VALID;

ALTER TABLE "ArsenalItem"
  ADD CONSTRAINT "ArsenalItem_businessPackId_enterpriseId_fkey"
  FOREIGN KEY ("businessPackId", "enterpriseId")
  REFERENCES "BusinessPack"("id", "enterpriseId")
  ON DELETE RESTRICT ON UPDATE RESTRICT
  NOT VALID;

ALTER TABLE "ReplyPhrase"
  ADD CONSTRAINT "ReplyPhrase_businessPackId_enterpriseId_fkey"
  FOREIGN KEY ("businessPackId", "enterpriseId")
  REFERENCES "BusinessPack"("id", "enterpriseId")
  ON DELETE RESTRICT ON UPDATE RESTRICT
  NOT VALID;

ALTER TABLE "BattleRecord"
  ADD CONSTRAINT "BattleRecord_customerId_businessPackId_fkey"
  FOREIGN KEY ("customerId", "businessPackId")
  REFERENCES "Customer"("id", "businessPackId")
  ON DELETE RESTRICT ON UPDATE RESTRICT
  NOT VALID;

ALTER TABLE "Customer" VALIDATE CONSTRAINT "Customer_businessPackId_enterpriseId_fkey";
ALTER TABLE "ArsenalItem" VALIDATE CONSTRAINT "ArsenalItem_businessPackId_enterpriseId_fkey";
ALTER TABLE "ReplyPhrase" VALIDATE CONSTRAINT "ReplyPhrase_businessPackId_enterpriseId_fkey";
ALTER TABLE "BattleRecord" VALIDATE CONSTRAINT "BattleRecord_customerId_businessPackId_fkey";

COMMIT;
