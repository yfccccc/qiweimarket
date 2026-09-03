-- Additive only. Historical migrations and existing Arsenal rows are unchanged.
ALTER TABLE "ArsenalItem"
 ADD COLUMN "sourceTenantId" TEXT, ADD COLUMN "sourceAssetId" TEXT,
 ADD COLUMN "sourceVersion" INTEGER, ADD COLUMN "sourceChecksum" TEXT,
 ADD COLUMN "sourceIdentity" TEXT, ADD COLUMN "sourceEnvelope" JSONB,
 ADD COLUMN "sourceValidFrom" TIMESTAMP(3), ADD COLUMN "sourceExpiresAt" TIMESTAMP(3),
 ADD COLUMN "sourceState" TEXT, ADD COLUMN "reviewedBy" TEXT, ADD COLUMN "reviewedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "ArsenalItem_id_enterpriseId_businessPackId_key" ON "ArsenalItem"("id","enterpriseId","businessPackId");
CREATE UNIQUE INDEX "ArsenalItem_id_enterpriseId_key" ON "ArsenalItem"("id","enterpriseId");
CREATE UNIQUE INDEX "User_id_enterpriseId_key" ON "User"("id","enterpriseId");
ALTER TABLE "ArsenalItem" ADD CONSTRAINT "ArsenalItem_sourceReviewer_fkey" FOREIGN KEY ("reviewedBy","enterpriseId") REFERENCES "User"("id","enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX "ArsenalItem_enterpriseId_sourceTenantId_sourceAssetId_sourceVersion_key" ON "ArsenalItem"("enterpriseId","sourceTenantId","sourceAssetId","sourceVersion");
ALTER TABLE "ArsenalItem" ADD CONSTRAINT "ArsenalItem_source_shape" CHECK ((
 ("sourceAssetId" IS NULL AND "sourceTenantId" IS NULL AND "sourceVersion" IS NULL AND "sourceEnvelope" IS NULL AND "sourceState" IS NULL)
 OR ("sourceAssetId" IS NOT NULL AND "sourceTenantId" IS NOT NULL AND "sourceVersion" > 0
 AND "sourceChecksum" ~ '^[a-f0-9]{64}$' AND "sourceIdentity" ~ '^[a-f0-9]{64}$'
 AND "sourceEnvelope" IS NOT NULL AND "sourceValidFrom" IS NOT NULL AND "sourceExpiresAt" > "sourceValidFrom"
 AND "sourceState" IN ('ACTIVE','WITHDRAWN','EXPIRED','SUPERSEDED'))) IS TRUE);
CREATE TABLE "ContentSupplyDelivery" (
 "id" TEXT PRIMARY KEY, "enterpriseId" TEXT NOT NULL, "businessPackId" TEXT NOT NULL,
 "sourceTenantId" TEXT NOT NULL, "sourceAssetId" TEXT NOT NULL, "sourceVersion" INTEGER NOT NULL,
 "deliveryId" TEXT NOT NULL, "idempotencyKey" TEXT NOT NULL, "eventType" TEXT NOT NULL,
 "checksum" TEXT NOT NULL, "contentIdentity" TEXT NOT NULL, "arsenalId" TEXT,
 "status" TEXT NOT NULL, "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
 FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT,
 FOREIGN KEY ("businessPackId","enterpriseId") REFERENCES "BusinessPack"("id","enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("arsenalId","enterpriseId","businessPackId") REFERENCES "ArsenalItem"("id","enterpriseId","businessPackId") ON DELETE RESTRICT ON UPDATE RESTRICT);
CREATE UNIQUE INDEX "ContentSupplyDelivery_sourceTenantId_deliveryId_key" ON "ContentSupplyDelivery"("sourceTenantId","deliveryId");
CREATE UNIQUE INDEX "ContentSupplyDelivery_sourceTenantId_idempotencyKey_key" ON "ContentSupplyDelivery"("sourceTenantId","idempotencyKey");
CREATE UNIQUE INDEX "ContentSupplyDelivery_sourceTenantId_sourceAssetId_sourceVersion_eventType_key" ON "ContentSupplyDelivery"("sourceTenantId","sourceAssetId","sourceVersion","eventType");
CREATE INDEX "ContentSupplyDelivery_enterpriseId_businessPackId_sourceAssetId_idx" ON "ContentSupplyDelivery"("enterpriseId","businessPackId","sourceAssetId");
CREATE TABLE "ContentSupplyNonce" (
 "id" TEXT PRIMARY KEY, "enterpriseId" TEXT NOT NULL, "sourceTenantId" TEXT NOT NULL,
 "nonceHash" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL,
 FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT);
CREATE UNIQUE INDEX "ContentSupplyNonce_sourceTenantId_nonceHash_key" ON "ContentSupplyNonce"("sourceTenantId","nonceHash");
CREATE INDEX "ContentSupplyNonce_expiresAt_idx" ON "ContentSupplyNonce"("expiresAt");
CREATE TABLE "ContentSupplyAudit" (
 "id" TEXT PRIMARY KEY, "enterpriseId" TEXT, "actorId" TEXT, "arsenalId" TEXT,
 "action" TEXT NOT NULL, "operationId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
 FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT,
 FOREIGN KEY ("arsenalId","enterpriseId") REFERENCES "ArsenalItem"("id","enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("actorId","enterpriseId") REFERENCES "User"("id","enterpriseId") ON DELETE RESTRICT ON UPDATE RESTRICT,
 CHECK (("arsenalId" IS NULL AND "actorId" IS NULL) OR "enterpriseId" IS NOT NULL));
CREATE UNIQUE INDEX "ContentSupplyAudit_operationId_key" ON "ContentSupplyAudit"("operationId");
CREATE INDEX "ContentSupplyAudit_enterpriseId_arsenalId_createdAt_idx" ON "ContentSupplyAudit"("enterpriseId","arsenalId","createdAt");
CREATE FUNCTION content_supply_immutable_arsenal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN
   IF OLD."sourceAssetId" IS NOT NULL THEN RAISE EXCEPTION 'CONTENT_SUPPLY_HISTORY_IMMUTABLE'; END IF;
   RETURN OLD;
 END IF;
 IF TG_OP = 'UPDATE' AND OLD."sourceAssetId" IS NOT NULL THEN
   IF (to_jsonb(OLD) - ARRAY['title','status','sourceState','reviewedBy','reviewedAt'])
      IS DISTINCT FROM (to_jsonb(NEW) - ARRAY['title','status','sourceState','reviewedBy','reviewedAt'])
   THEN RAISE EXCEPTION 'CONTENT_SUPPLY_FACTS_IMMUTABLE'; END IF;
   IF OLD."reviewedAt" IS NOT NULL AND (NEW."reviewedAt" IS DISTINCT FROM OLD."reviewedAt" OR NEW."reviewedBy" IS DISTINCT FROM OLD."reviewedBy")
   THEN RAISE EXCEPTION 'CONTENT_SUPPLY_REVIEW_IMMUTABLE'; END IF;
   IF OLD."sourceState" <> 'ACTIVE' AND NEW."sourceState" <> OLD."sourceState"
   THEN RAISE EXCEPTION 'CONTENT_SUPPLY_TERMINAL_STATE'; END IF;
 END IF;
 IF NEW."sourceAssetId" IS NOT NULL THEN
   IF TG_OP = 'INSERT' AND (NEW."status" <> 'draft' OR NEW."reviewedAt" IS NOT NULL OR NEW."reviewedBy" IS NOT NULL)
   THEN RAISE EXCEPTION 'CONTENT_SUPPLY_DRAFT_ONLY'; END IF;
   IF NEW."status" = 'published' AND (NEW."sourceState" <> 'ACTIVE' OR NEW."reviewedAt" IS NULL OR NEW."reviewedBy" IS NULL OR NEW."sourceExpiresAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') OR NEW."sourceValidFrom" > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))
   THEN RAISE EXCEPTION 'CONTENT_SUPPLY_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER content_supply_arsenal_guard BEFORE INSERT OR UPDATE OR DELETE ON "ArsenalItem" FOR EACH ROW EXECUTE FUNCTION content_supply_immutable_arsenal();
CREATE FUNCTION content_supply_history_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'CONTENT_SUPPLY_HISTORY_IMMUTABLE'; END $$;
CREATE TRIGGER content_supply_delivery_guard BEFORE UPDATE OR DELETE ON "ContentSupplyDelivery" FOR EACH ROW EXECUTE FUNCTION content_supply_history_immutable();
CREATE TRIGGER content_supply_audit_guard BEFORE UPDATE OR DELETE ON "ContentSupplyAudit" FOR EACH ROW EXECUTE FUNCTION content_supply_history_immutable();
