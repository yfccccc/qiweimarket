ALTER TABLE "Customer"
ADD COLUMN "wecomExternalUserId" TEXT;

CREATE UNIQUE INDEX "Customer_enterpriseId_wecomExternalUserId_key"
ON "Customer"("enterpriseId", "wecomExternalUserId");
