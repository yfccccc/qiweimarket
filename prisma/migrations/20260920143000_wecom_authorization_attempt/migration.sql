-- Additive authorization-attempt journal. Existing authorizations remain unchanged and usable by v1.1.2 rollback.
CREATE TABLE "WecomAuthorizationAttempt" (
    "authCodeHash" TEXT NOT NULL,
    "suiteId" TEXT NOT NULL,
    "authCodeCiphertext" TEXT,
    "permanentCodeCiphertext" TEXT,
    "corpId" TEXT,
    "corpName" TEXT,
    "agentId" TEXT,
    "authUserId" TEXT,
    "status" TEXT NOT NULL,
    "claimToken" TEXT,
    "claimExpiresAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastErrorCode" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WecomAuthorizationAttempt_pkey" PRIMARY KEY ("authCodeHash")
);

CREATE INDEX "WecomAuthorizationAttempt_status_claimExpiresAt_idx" ON "WecomAuthorizationAttempt"("status", "claimExpiresAt");
CREATE INDEX "WecomAuthorizationAttempt_suiteId_corpId_idx" ON "WecomAuthorizationAttempt"("suiteId", "corpId");

ALTER TABLE "WecomAuthorizationAttempt" ADD CONSTRAINT "WecomAuthorizationAttempt_suiteId_fkey" FOREIGN KEY ("suiteId") REFERENCES "WecomSuiteCredential"("suiteId") ON DELETE RESTRICT ON UPDATE CASCADE;
