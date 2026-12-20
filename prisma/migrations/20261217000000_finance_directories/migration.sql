BEGIN;
-- CreateTable
CREATE TABLE "financial_accounts" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "jurisdiction" "Jurisdiction" NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "currency" "Currency" NOT NULL,
    "type" TEXT NOT NULL,
    "bank" TEXT NOT NULL,
    "masked_number" TEXT NOT NULL,
    "note" TEXT NOT NULL,

    CONSTRAINT "financial_accounts_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateTable
CREATE TABLE "transaction_categories" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "jurisdiction" "Jurisdiction" NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "direction" TEXT NOT NULL,

    CONSTRAINT "transaction_categories_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateTable
CREATE TABLE "counterparties" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "jurisdiction" "Jurisdiction" NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "role" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "registration" TEXT NOT NULL,
    "tax_id" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "bank_details" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "name_hash" TEXT NOT NULL,
    "tax_hash" TEXT,

    CONSTRAINT "counterparties_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateTable
CREATE TABLE "opening_balances" (
    "company_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "opening_date" DATE NOT NULL,
    "amount" DECIMAL(17,2) NOT NULL,
    "source" VARCHAR(200) NOT NULL,
    "author_id" UUID NOT NULL,

    CONSTRAINT "opening_balances_pkey" PRIMARY KEY ("company_id","account_id")
);

-- CreateTable
CREATE TABLE "finance_command_receipts" (
    "company_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "operation" TEXT NOT NULL,
    "key" UUID NOT NULL,
    "request_hash" TEXT NOT NULL,
    "registration_id" UUID NOT NULL,
    "requires_confirm" BOOLEAN NOT NULL,
    "result_id" UUID NOT NULL,
    "result_version" INTEGER NOT NULL,
    "event_id" UUID NOT NULL,

    CONSTRAINT "finance_command_receipts_pkey" PRIMARY KEY ("company_id","actor_id","operation","key")
);

-- CreateIndex
CREATE INDEX "financial_accounts_company_id_registration_id_name_id_idx" ON "financial_accounts"("company_id", "registration_id", "name", "id");

-- CreateIndex
CREATE UNIQUE INDEX "financial_accounts_company_id_registration_id_id_currency_key" ON "financial_accounts"("company_id", "registration_id", "id", "currency");

-- CreateIndex
CREATE INDEX "transaction_categories_company_id_registration_id_name_id_idx" ON "transaction_categories"("company_id", "registration_id", "name", "id");

-- CreateIndex
CREATE INDEX "counterparties_company_id_registration_id_name_hash_idx" ON "counterparties"("company_id", "registration_id", "name_hash");

-- CreateIndex
CREATE INDEX "counterparties_company_id_registration_id_tax_hash_idx" ON "counterparties"("company_id", "registration_id", "tax_hash");

-- CreateIndex
CREATE INDEX "counterparties_company_id_registration_id_name_id_idx" ON "counterparties"("company_id", "registration_id", "name", "id");

-- CreateIndex
CREATE UNIQUE INDEX "company_registrations_company_id_id_jurisdiction_key" ON "company_registrations"("company_id", "id", "jurisdiction");

-- AddForeignKey
ALTER TABLE "financial_accounts" ADD CONSTRAINT "financial_accounts_company_id_registration_id_jurisdiction_fkey" FOREIGN KEY ("company_id", "registration_id", "jurisdiction") REFERENCES "company_registrations"("company_id", "id", "jurisdiction") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_categories" ADD CONSTRAINT "transaction_categories_company_id_registration_id_jurisdic_fkey" FOREIGN KEY ("company_id", "registration_id", "jurisdiction") REFERENCES "company_registrations"("company_id", "id", "jurisdiction") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "counterparties" ADD CONSTRAINT "counterparties_company_id_registration_id_jurisdiction_fkey" FOREIGN KEY ("company_id", "registration_id", "jurisdiction") REFERENCES "company_registrations"("company_id", "id", "jurisdiction") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "opening_balances" ADD CONSTRAINT "opening_balances_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "opening_balances" ADD CONSTRAINT "opening_balances_company_id_account_id_fkey" FOREIGN KEY ("company_id", "account_id") REFERENCES "financial_accounts"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "finance_command_receipts" ADD CONSTRAINT "finance_command_receipts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "finance_command_receipts" ADD CONSTRAINT "finance_command_receipts_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "finance_command_receipts" ADD CONSTRAINT "finance_command_receipts_company_id_event_id_fkey" FOREIGN KEY ("company_id", "event_id") REFERENCES "access_audit_events"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE financial_accounts ADD CHECK (
  version > 0 AND btrim(name) <> '' AND type IN ('bank','cash','wallet','otherAccount')
  AND masked_number ~ '^[•*Xx -]*[0-9]{0,4}$' AND length(masked_number) <= 200
  AND ((jurisdiction='PMR' AND currency='PRB') OR (jurisdiction='MOLDOVA' AND currency='MDL'))
);
ALTER TABLE transaction_categories ADD CHECK (
  version > 0 AND btrim(name) <> '' AND direction IN ('income','expense')
);
ALTER TABLE counterparties ADD CHECK (
  version > 0 AND btrim(name) <> '' AND role IN ('customer','supplier','both')
  AND type IN ('individual','organization') AND bank_details ~ '^[•*Xx -]*[0-9]{0,4}$'
  AND length(bank_details) <= 200 AND name_hash ~ '^[a-f0-9]{64}$'
  AND (tax_hash IS NULL) = (tax_id = '') AND tax_hash ~ '^[a-f0-9]{64}$'
);
ALTER TABLE opening_balances ADD CHECK (
  amount <> 'NaN'::numeric AND isfinite(opening_date) AND btrim(source) <> ''
);
ALTER TABLE finance_command_receipts ADD CHECK (
  result_version > 0 AND request_hash ~ '^[a-f0-9]{64}$'
);
CREATE TRIGGER immutable_finance_receipts BEFORE UPDATE OR DELETE OR TRUNCATE ON finance_command_receipts
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();

CREATE FUNCTION require_opening_balance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM opening_balances WHERE company_id=NEW.company_id AND account_id=NEW.id) THEN
    RAISE EXCEPTION 'missing opening balance' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER account_requires_opening AFTER INSERT ON financial_accounts
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_opening_balance();

CREATE TRIGGER preserve_opening BEFORE DELETE OR TRUNCATE ON opening_balances
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();
CREATE TRIGGER preserve_opening_identity BEFORE UPDATE OF company_id,account_id ON opening_balances
  FOR EACH ROW EXECUTE FUNCTION reject_access_audit_rewrite();

CREATE FUNCTION guard_directory_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.archived OR NEW.version <> OLD.version+1 OR
     (NEW.company_id,NEW.registration_id,NEW.jurisdiction,NEW.id) IS DISTINCT FROM
     (OLD.company_id,OLD.registration_id,OLD.jurisdiction,OLD.id) THEN
    RAISE EXCEPTION 'invalid directory transition' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
DO $$
DECLARE directory text;
BEGIN
  FOREACH directory IN ARRAY ARRAY['financial_accounts','transaction_categories','counterparties'] LOOP
    EXECUTE format('CREATE TRIGGER guard_update BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION guard_directory_update()',directory);
    EXECUTE format('CREATE TRIGGER preserve_history BEFORE DELETE OR TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite()',directory);
  END LOOP;
END $$;
COMMIT;
