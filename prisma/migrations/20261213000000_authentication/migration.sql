BEGIN;

-- CreateEnum
CREATE TYPE "ChallengePurpose" AS ENUM ('verify', 'reset');

-- CreateEnum
CREATE TYPE "DisplayMode" AS ENUM ('Pro', 'Lite');

-- CreateEnum
CREATE TYPE "AccountLanguage" AS ENUM ('ru', 'ro', 'en');

-- CreateEnum
CREATE TYPE "AuthEvent" AS ENUM ('registered', 'verified', 'signed_in', 'sign_in_failed', 'signed_out', 'sessions_revoked', 'recovery_requested', 'password_changed', 'disabled');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "email_verified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "authentication_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "password" TEXT,

    CONSTRAINT "authentication_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "authentication_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_digest" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_active_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "ip_address" TEXT,
    "device" TEXT,

    CONSTRAINT "authentication_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "authentication_challenges" (
    "digest" TEXT NOT NULL,
    "purpose" "ChallengePurpose" NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "authentication_challenges_pkey" PRIMARY KEY ("digest")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "user_id" UUID NOT NULL,
    "language" "AccountLanguage" NOT NULL DEFAULT 'ru',
    "display_mode" "DisplayMode" NOT NULL DEFAULT 'Pro',

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "authentication_security_events" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "kind" "AuthEvent" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "authentication_security_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "authentication_rate_limits" (
    "key" TEXT NOT NULL,
    "hits" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "authentication_rate_limits_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "authentication_accounts_user_id_idx" ON "authentication_accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "authentication_accounts_provider_id_account_id_key" ON "authentication_accounts"("provider_id", "account_id");

-- CreateIndex
CREATE UNIQUE INDEX "authentication_sessions_token_digest_key" ON "authentication_sessions"("token_digest");

-- CreateIndex
CREATE INDEX "authentication_sessions_user_id_revoked_at_expires_at_idx" ON "authentication_sessions"("user_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "authentication_challenges_user_id_purpose_key" ON "authentication_challenges"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "authentication_security_events_user_id_created_at_idx" ON "authentication_security_events"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "authentication_rate_limits_expires_at_idx" ON "authentication_rate_limits"("expires_at");

-- AddForeignKey
ALTER TABLE "authentication_accounts" ADD CONSTRAINT "authentication_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "authentication_sessions" ADD CONSTRAINT "authentication_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "authentication_challenges" ADD CONSTRAINT "authentication_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "authentication_security_events" ADD CONSTRAINT "authentication_security_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO user_preferences (user_id) SELECT id FROM users;
ALTER TABLE authentication_accounts ADD CONSTRAINT credential_owner
    CHECK (provider_id <> 'credential' OR (account_id = user_id::text AND password IS NOT NULL));
ALTER TABLE authentication_sessions ADD CONSTRAINT session_digest CHECK (token_digest ~ '^[0-9a-f]{64}$');
ALTER TABLE authentication_challenges ADD CONSTRAINT challenge_digest CHECK (digest ~ '^[0-9a-f]{64}$');

-- Administrative SQL and future management services share the same disable boundary.
CREATE FUNCTION revoke_disabled_user() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE authentication_sessions SET revoked_at = CURRENT_TIMESTAMP
      WHERE user_id = NEW.id AND revoked_at IS NULL;
    DELETE FROM authentication_challenges WHERE user_id = NEW.id;
    INSERT INTO authentication_security_events (id, user_id, kind)
      VALUES (gen_random_uuid(), NEW.id, 'disabled');
    RETURN NEW;
END;
$$;
CREATE TRIGGER revoke_disabled_user AFTER UPDATE OF disabled_at ON users
    FOR EACH ROW WHEN (OLD.disabled_at IS NULL AND NEW.disabled_at IS NOT NULL)
    EXECUTE FUNCTION revoke_disabled_user();
COMMIT;
