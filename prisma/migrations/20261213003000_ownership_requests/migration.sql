BEGIN;

-- CreateEnum
CREATE TYPE "OwnershipOperation" AS ENUM ('add', 'transfer');

-- CreateTable
CREATE TABLE "ownership_requests" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "source_membership_id" UUID NOT NULL,
    "source_session_id" UUID NOT NULL,
    "target_membership_id" UUID NOT NULL,
    "operation" "OwnershipOperation" NOT NULL,
    "requested_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "ownership_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ownership_requests_company_id_target_membership_id_idx" ON "ownership_requests"("company_id", "target_membership_id");

CREATE INDEX "ownership_requests_source_session_id_idx" ON "ownership_requests"("source_session_id");

ALTER TABLE "ownership_requests" ADD CONSTRAINT "ownership_requests_source_session_id_fkey" FOREIGN KEY ("source_session_id") REFERENCES "authentication_sessions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ownership_requests" ADD CONSTRAINT "ownership_requests_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ownership_requests" ADD CONSTRAINT "ownership_requests_company_id_source_membership_id_fkey" FOREIGN KEY ("company_id", "source_membership_id") REFERENCES "memberships"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ownership_requests" ADD CONSTRAINT "ownership_requests_company_id_target_membership_id_fkey" FOREIGN KEY ("company_id", "target_membership_id") REFERENCES "memberships"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE ownership_requests ADD CONSTRAINT ownership_request_state_check CHECK (
    source_membership_id <> target_membership_id
    AND expires_at > requested_at
    AND (accepted_at IS NULL OR (accepted_at >= requested_at AND accepted_at < expires_at))
    AND (revoked_at IS NULL OR revoked_at >= requested_at)
    AND (accepted_at IS NULL OR revoked_at IS NULL)
);
CREATE UNIQUE INDEX ownership_request_open_pair_key
    ON ownership_requests (company_id, source_membership_id, target_membership_id)
    WHERE accepted_at IS NULL AND revoked_at IS NULL;

-- Fail closed on reserved keys with conflicting contents or invalid non-revoked ownership.
-- Seeded, unverified identities are preserved and do not count as active owners.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM roles r
        WHERE r.key = 'platformAdmin' OR (r.key = 'owner' AND (
            r.archived_at IS NOT NULL OR
            (SELECT array_agg(permission_code ORDER BY permission_code) FROM role_permissions WHERE role_id = r.id)
              IS DISTINCT FROM ARRAY[
                'accounting.create','accounting.export','accounting.post','accounting.read','accounting.reverse',
                'audit.read','calendar.read','documents.archive','documents.download','documents.own',
                'documents.read','documents.review','documents.upload','finance.archive','finance.confirm',
                'finance.create','finance.export','finance.read','finance.update','periods.close','periods.reopen',
                'regulatory.read','reporting.approve','reporting.create','reporting.export','reporting.read',
                'reporting.review','roles.manage','settings.manage','tasks.create','tasks.own','tasks.read',
                'users.invite','users.manage','users.read'
              ]::text[]
        ))
    ) OR EXISTS (
        SELECT 1 FROM role_assignments a JOIN roles r ON r.company_id = a.company_id AND r.id = a.role_id
        WHERE r.key = 'owner' AND a.revoked_at IS NULL AND (a.registration_id IS NOT NULL OR a.expires_at IS NOT NULL)
    ) THEN
        RAISE EXCEPTION 'Conflicting reserved ownership data requires explicit reconciliation';
    END IF;
END
$$;

COMMIT;
