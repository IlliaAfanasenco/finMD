BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Jurisdiction" AS ENUM ('PMR', 'MOLDOVA');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('PRB', 'MDL');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('active', 'suspended');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabled_at" TIMESTAMPTZ(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_registrations" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "jurisdiction" "Jurisdiction" NOT NULL,
    "name" TEXT NOT NULL,
    "authority" TEXT,
    "registration_number" TEXT,
    "base_currency" "Currency" NOT NULL,
    "active_from" DATE,
    "active_until" DATE,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "company_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'active',
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "code" TEXT NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_code" TEXT NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_code")
);

-- CreateTable
CREATE TABLE "registration_access" (
    "company_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,

    CONSTRAINT "registration_access_pkey" PRIMARY KEY ("company_id","membership_id","registration_id")
);

-- CreateTable
CREATE TABLE "role_assignments" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "registration_id" UUID,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "role_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "companies_organization_id_idx" ON "companies"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "company_registrations_company_id_id_key" ON "company_registrations"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "company_registrations_jurisdiction_authority_registration_n_key" ON "company_registrations"("jurisdiction", "authority", "registration_number");

-- CreateIndex
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_company_id_id_key" ON "memberships"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_company_id_user_id_key" ON "memberships"("company_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_company_id_id_key" ON "roles"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_company_id_key_key" ON "roles"("company_id", "key");

-- CreateIndex
CREATE INDEX "role_permissions_permission_code_idx" ON "role_permissions"("permission_code");

-- CreateIndex
CREATE INDEX "registration_access_company_id_registration_id_idx" ON "registration_access"("company_id", "registration_id");

-- CreateIndex
CREATE INDEX "role_assignments_company_id_membership_id_registration_id_idx" ON "role_assignments"("company_id", "membership_id", "registration_id");

-- CreateIndex
CREATE INDEX "role_assignments_company_id_role_id_idx" ON "role_assignments"("company_id", "role_id");

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "company_registrations" ADD CONSTRAINT "company_registrations_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_code_fkey" FOREIGN KEY ("permission_code") REFERENCES "permissions"("code") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "registration_access" ADD CONSTRAINT "registration_access_company_id_membership_id_fkey" FOREIGN KEY ("company_id", "membership_id") REFERENCES "memberships"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "registration_access" ADD CONSTRAINT "registration_access_company_id_registration_id_fkey" FOREIGN KEY ("company_id", "registration_id") REFERENCES "company_registrations"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "role_assignments" ADD CONSTRAINT "role_assignments_company_id_membership_id_fkey" FOREIGN KEY ("company_id", "membership_id") REFERENCES "memberships"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "role_assignments" ADD CONSTRAINT "role_assignments_company_id_role_id_fkey" FOREIGN KEY ("company_id", "role_id") REFERENCES "roles"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "role_assignments" ADD CONSTRAINT "role_assignments_company_id_membership_id_registration_id_fkey" FOREIGN KEY ("company_id", "membership_id", "registration_id") REFERENCES "registration_access"("company_id", "membership_id", "registration_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Invariants expressed directly in PostgreSQL.
ALTER TABLE "users"
    ADD CONSTRAINT "users_email_normalized_check"
    CHECK ("email" <> '' AND "email" = lower(btrim("email")));

ALTER TABLE "company_registrations"
    ADD CONSTRAINT "company_registrations_currency_check"
    CHECK (("jurisdiction" = 'PMR' AND "base_currency" = 'PRB')
        OR ("jurisdiction" = 'MOLDOVA' AND "base_currency" = 'MDL')),
    ADD CONSTRAINT "company_registrations_dates_check"
    CHECK ("active_from" IS NULL OR "active_until" IS NULL OR "active_from" < "active_until");

ALTER TABLE "memberships"
    ADD CONSTRAINT "memberships_end_check"
    CHECK ("ended_at" IS NULL OR ("status" = 'suspended' AND "ended_at" >= "joined_at"));

ALTER TABLE "permissions"
    ADD CONSTRAINT "permissions_company_only_check"
    CHECK ("code" <> '' AND "code" NOT LIKE 'platform.%');

ALTER TABLE "role_assignments"
    ADD CONSTRAINT "role_assignments_dates_check"
    CHECK (("expires_at" IS NULL OR "expires_at" > "assigned_at")
       AND ("revoked_at" IS NULL OR "revoked_at" >= "assigned_at"));

CREATE UNIQUE INDEX "role_assignments_company_current_key"
    ON "role_assignments" ("company_id", "membership_id", "role_id")
    WHERE "registration_id" IS NULL AND "revoked_at" IS NULL;

CREATE UNIQUE INDEX "role_assignments_registration_current_key"
    ON "role_assignments" ("company_id", "membership_id", "role_id", "registration_id")
    WHERE "registration_id" IS NOT NULL AND "revoked_at" IS NULL;

COMMIT;
