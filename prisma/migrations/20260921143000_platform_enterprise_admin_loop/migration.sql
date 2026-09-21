BEGIN;

CREATE TABLE "PlatformAdmin" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformAdmin_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlatformAdmin_passwordHash_format_check" CHECK (
    "passwordHash" ~ '^pbkdf2-sha256\$[0-9]{6,7}\$[A-Za-z0-9_-]{22,}\$[A-Za-z0-9_-]{43}$'
  )
);

CREATE UNIQUE INDEX "PlatformAdmin_email_key" ON "PlatformAdmin"("email");

CREATE TABLE "EnterpriseWebsiteProvisioning" (
  "enterpriseId" TEXT NOT NULL,
  "platformAdminId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EnterpriseWebsiteProvisioning_pkey" PRIMARY KEY ("enterpriseId"),
  CONSTRAINT "EnterpriseWebsiteProvisioning_enterpriseId_fkey"
    FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EnterpriseWebsiteProvisioning_platformAdminId_fkey"
    FOREIGN KEY ("platformAdminId") REFERENCES "PlatformAdmin"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "EnterpriseWebsiteProvisioning_platformAdminId_createdAt_idx"
  ON "EnterpriseWebsiteProvisioning"("platformAdminId", "createdAt");

COMMIT;
