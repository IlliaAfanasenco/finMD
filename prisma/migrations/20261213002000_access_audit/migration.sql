BEGIN;

-- CreateEnum
CREATE TYPE "AuditOutcome" AS ENUM ('success', 'denied');

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "access_version" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "access_audit_events" (
    "id" UUID NOT NULL,
    "company_id" UUID,
    "registration_id" UUID,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "target_id" UUID,
    "outcome" "AuditOutcome" NOT NULL,
    "reason" TEXT,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "correlation_id" UUID NOT NULL,
    "access_version" INTEGER,
    "changes" JSONB,

    CONSTRAINT "access_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_command_receipts" (
    "company_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "operation" TEXT NOT NULL,
    "key" UUID NOT NULL,
    "request_hash" TEXT NOT NULL,
    "event_id" UUID NOT NULL,

    CONSTRAINT "access_command_receipts_pkey" PRIMARY KEY ("company_id","actor_id","operation","key")
);

-- CreateIndex
CREATE INDEX "access_audit_events_company_id_registration_id_occurred_at_idx" ON "access_audit_events"("company_id", "registration_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "access_audit_events_company_id_id_key" ON "access_audit_events"("company_id", "id");

-- AddForeignKey
ALTER TABLE "access_audit_events" ADD CONSTRAINT "access_audit_events_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "access_audit_events" ADD CONSTRAINT "access_audit_events_company_id_registration_id_fkey" FOREIGN KEY ("company_id", "registration_id") REFERENCES "company_registrations"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "access_audit_events" ADD CONSTRAINT "access_audit_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "access_command_receipts" ADD CONSTRAINT "access_command_receipts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "access_command_receipts" ADD CONSTRAINT "access_command_receipts_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "access_command_receipts" ADD CONSTRAINT "access_command_receipts_company_id_event_id_fkey" FOREIGN KEY ("company_id", "event_id") REFERENCES "access_audit_events"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE companies ADD CONSTRAINT companies_access_version_check CHECK (access_version >= 0);
ALTER TABLE access_audit_events ADD CONSTRAINT access_audit_event_shape_check CHECK (
    (registration_id IS NULL OR company_id IS NOT NULL)
    AND ((outcome = 'success' AND company_id IS NOT NULL AND access_version >= 0
          AND access_version IS NOT NULL AND target_id IS NOT NULL AND reason IS NULL)
        OR (outcome = 'denied' AND target_id IS NULL AND reason IS NOT NULL
            AND changes IS NULL AND access_version IS NULL))
);
ALTER TABLE access_command_receipts ADD CONSTRAINT access_request_hash_check
    CHECK (request_hash ~ '^[0-9a-f]{64}$');

REVOKE UPDATE, DELETE, TRUNCATE ON access_audit_events FROM PUBLIC;
CREATE FUNCTION reject_access_audit_rewrite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'access audit is append-only' USING ERRCODE = '42501';
END
$$;
CREATE TRIGGER access_audit_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON access_audit_events
    FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();

COMMIT;
