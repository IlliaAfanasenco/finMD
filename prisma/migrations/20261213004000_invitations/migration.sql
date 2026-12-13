-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "inviter_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "token_digest" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "delivered_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "accepted_at" TIMESTAMPTZ(3),
    "accepted_by" UUID,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation_grants" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "registration_id" UUID,
    "expires_at" TIMESTAMPTZ(3),

    CONSTRAINT "invitation_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_digest_key" ON "invitations"("token_digest");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_company_id_id_key" ON "invitations"("company_id", "id");

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_accepted_by_fkey" FOREIGN KEY ("accepted_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_company_id_inviter_id_fkey" FOREIGN KEY ("company_id", "inviter_id") REFERENCES "memberships"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "invitation_grants" ADD CONSTRAINT "invitation_grants_company_id_invitation_id_fkey" FOREIGN KEY ("company_id", "invitation_id") REFERENCES "invitations"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "invitation_grants" ADD CONSTRAINT "invitation_grants_company_id_role_id_fkey" FOREIGN KEY ("company_id", "role_id") REFERENCES "roles"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "invitation_grants" ADD CONSTRAINT "invitation_grants_company_id_registration_id_fkey" FOREIGN KEY ("company_id", "registration_id") REFERENCES "company_registrations"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE invitations ADD CONSTRAINT invitation_state CHECK (
  email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254
  AND token_digest ~ '^[0-9a-f]{64}$' AND fingerprint ~ '^[0-9a-f]{64}$'
  AND expires_at > created_at
  AND (accepted_at IS NULL) = (accepted_by IS NULL)
  AND (accepted_at IS NULL OR (revoked_at IS NULL AND delivered_at IS NOT NULL
       AND accepted_at >= delivered_at AND accepted_at < expires_at))
  AND (delivered_at IS NULL OR delivered_at >= created_at)
  AND (revoked_at IS NULL OR revoked_at >= created_at)
);
CREATE UNIQUE INDEX invitation_pending ON invitations(company_id,email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE UNIQUE INDEX invitation_company_grant ON invitation_grants(company_id,invitation_id,role_id)
  WHERE registration_id IS NULL;
CREATE UNIQUE INDEX invitation_registration_grant ON invitation_grants(company_id,invitation_id,role_id,registration_id)
  WHERE registration_id IS NOT NULL;
