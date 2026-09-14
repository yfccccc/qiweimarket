-- A Suite ticket is shared by every enterprise authorized under the same third-party application.
CREATE TABLE "WecomSuiteCredential" (
    "suiteId" TEXT NOT NULL,
    "suiteTicketCiphertext" TEXT NOT NULL,
    "ticketUpdatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WecomSuiteCredential_pkey" PRIMARY KEY ("suiteId")
);

CREATE TABLE "WecomAuthorization" (
    "suiteId" TEXT NOT NULL,
    "corpId" TEXT NOT NULL,
    "enterpriseId" TEXT NOT NULL,
    "permanentCodeCiphertext" TEXT NOT NULL,
    "lastAuthCodeHash" TEXT,
    "agentId" TEXT,
    "authorizationStatus" TEXT NOT NULL,
    "authorizedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    CONSTRAINT "WecomAuthorization_pkey" PRIMARY KEY ("suiteId", "corpId")
);

CREATE TABLE "WecomEmployeeBinding" (
    "suiteId" TEXT NOT NULL,
    "corpId" TEXT NOT NULL,
    "enterpriseId" TEXT NOT NULL,
    "wecomUserId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WecomEmployeeBinding_pkey" PRIMARY KEY ("suiteId", "corpId", "wecomUserId")
);

CREATE UNIQUE INDEX "WecomAuthorization_suiteId_corpId_enterpriseId_key" ON "WecomAuthorization"("suiteId", "corpId", "enterpriseId");
CREATE UNIQUE INDEX "WecomAuthorization_lastAuthCodeHash_key" ON "WecomAuthorization"("lastAuthCodeHash");
CREATE INDEX "WecomAuthorization_enterpriseId_authorizationStatus_idx" ON "WecomAuthorization"("enterpriseId", "authorizationStatus");
CREATE UNIQUE INDEX "WecomEmployeeBinding_suiteId_corpId_userId_key" ON "WecomEmployeeBinding"("suiteId", "corpId", "userId");
CREATE INDEX "WecomEmployeeBinding_enterpriseId_userId_idx" ON "WecomEmployeeBinding"("enterpriseId", "userId");

ALTER TABLE "WecomAuthorization" ADD CONSTRAINT "WecomAuthorization_suiteId_fkey" FOREIGN KEY ("suiteId") REFERENCES "WecomSuiteCredential"("suiteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WecomAuthorization" ADD CONSTRAINT "WecomAuthorization_enterpriseId_fkey" FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WecomEmployeeBinding" ADD CONSTRAINT "WecomEmployeeBinding_suiteId_corpId_enterpriseId_fkey" FOREIGN KEY ("suiteId", "corpId", "enterpriseId") REFERENCES "WecomAuthorization"("suiteId", "corpId", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "WecomEmployeeBinding" ADD CONSTRAINT "WecomEmployeeBinding_enterpriseId_fkey" FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WecomEmployeeBinding" ADD CONSTRAINT "WecomEmployeeBinding_userId_enterpriseId_fkey" FOREIGN KEY ("userId", "enterpriseId") REFERENCES "User"("id", "enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
