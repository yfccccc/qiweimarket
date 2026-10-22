-- Additive only. Historical ownership and author identity are deliberately not inferred.
ALTER TABLE "Customer" ADD COLUMN "ownerUserId" TEXT, ADD COLUMN "assignmentVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_ownerUserId_enterpriseId_fkey" FOREIGN KEY ("ownerUserId", "enterpriseId") REFERENCES "User"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "Customer_enterpriseId_ownerUserId_nextFollowUpAt_idx" ON "Customer"("enterpriseId", "ownerUserId", "nextFollowUpAt");
ALTER TABLE "BattleRecord" ADD COLUMN "operatorUserId" TEXT;
CREATE TABLE "CustomerHandover" (
 "id" TEXT PRIMARY KEY, "enterpriseId" TEXT NOT NULL, "customerId" TEXT NOT NULL,
 "requestId" TEXT NOT NULL, "version" INTEGER NOT NULL,
 "fromUserId" TEXT, "fromName" TEXT NOT NULL, "toUserId" TEXT NOT NULL, "toName" TEXT NOT NULL,
 "actorUserId" TEXT NOT NULL, "actorName" TEXT NOT NULL, "note" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "CustomerHandover_customerId_enterpriseId_fkey" FOREIGN KEY ("customerId", "enterpriseId") REFERENCES "Customer"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "CustomerHandover_customerId_requestId_key" ON "CustomerHandover"("customerId", "requestId");
CREATE UNIQUE INDEX "CustomerHandover_customerId_version_key" ON "CustomerHandover"("customerId", "version");
CREATE INDEX "CustomerHandover_enterpriseId_customerId_createdAt_idx" ON "CustomerHandover"("enterpriseId", "customerId", "createdAt");
