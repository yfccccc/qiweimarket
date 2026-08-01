CREATE TABLE "BusinessPack" (
  "id" TEXT NOT NULL, "enterpriseId" TEXT NOT NULL, "name" TEXT NOT NULL, "enabled" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "BusinessPack_pkey" PRIMARY KEY ("id")
);
INSERT INTO "BusinessPack" ("id", "enterpriseId", "name") SELECT 'bp-local-default', "id", '默认业务包' FROM "Enterprise";
ALTER TABLE "Customer" ADD COLUMN "businessPackId" TEXT;
ALTER TABLE "ArsenalItem" ADD COLUMN "businessPackId" TEXT, ADD COLUMN "contentJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "ReplyPhrase" ADD COLUMN "businessPackId" TEXT;
ALTER TABLE "BattleRecord" ADD COLUMN "businessPackId" TEXT;
UPDATE "Customer" SET "businessPackId"='bp-local-default';
UPDATE "ArsenalItem" SET "businessPackId"='bp-local-default';
UPDATE "ReplyPhrase" SET "businessPackId"='bp-local-default';
UPDATE "BattleRecord" r SET "businessPackId"=c."businessPackId" FROM "Customer" c WHERE c."id"=r."customerId";
ALTER TABLE "Customer" ALTER COLUMN "businessPackId" SET NOT NULL;
ALTER TABLE "ArsenalItem" ALTER COLUMN "businessPackId" SET NOT NULL;
ALTER TABLE "ReplyPhrase" ALTER COLUMN "businessPackId" SET NOT NULL;
ALTER TABLE "BattleRecord" ALTER COLUMN "businessPackId" SET NOT NULL;
ALTER TABLE "BusinessPack" ADD CONSTRAINT "BusinessPack_enterpriseId_fkey" FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_businessPackId_fkey" FOREIGN KEY ("businessPackId") REFERENCES "BusinessPack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArsenalItem" ADD CONSTRAINT "ArsenalItem_businessPackId_fkey" FOREIGN KEY ("businessPackId") REFERENCES "BusinessPack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReplyPhrase" ADD CONSTRAINT "ReplyPhrase_businessPackId_fkey" FOREIGN KEY ("businessPackId") REFERENCES "BusinessPack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BattleRecord" ADD CONSTRAINT "BattleRecord_businessPackId_fkey" FOREIGN KEY ("businessPackId") REFERENCES "BusinessPack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
