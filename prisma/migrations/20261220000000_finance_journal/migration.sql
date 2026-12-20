BEGIN;
-- CreateTable
CREATE TABLE "financial_transactions" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "number" VARCHAR(40) NOT NULL,
    "status" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "author_id" UUID NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "comment" VARCHAR(2000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "posted_at" TIMESTAMPTZ(3),
    "reversal_of" UUID,

    CONSTRAINT "financial_transactions_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateTable
CREATE TABLE "transaction_entries" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "currency" "Currency" NOT NULL,
    "date" DATE NOT NULL,
    "direction" TEXT NOT NULL,
    "amount" DECIMAL(17,2) NOT NULL,
    "category_id" UUID,
    "counterparty_id" UUID,

    CONSTRAINT "transaction_entries_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateIndex
CREATE INDEX "financial_transactions_company_id_reversal_of_idx" ON "financial_transactions"("company_id", "reversal_of");

-- CreateIndex
CREATE UNIQUE INDEX "financial_transactions_company_id_number_key" ON "financial_transactions"("company_id", "number");

-- CreateIndex
CREATE INDEX "transaction_entries_company_id_registration_id_date_id_idx" ON "transaction_entries"("company_id", "registration_id", "date", "id");

-- CreateIndex
CREATE INDEX "transaction_entries_company_id_account_id_date_id_idx" ON "transaction_entries"("company_id", "account_id", "date", "id");

-- CreateIndex
CREATE UNIQUE INDEX "transaction_entries_company_id_transaction_id_direction_key" ON "transaction_entries"("company_id", "transaction_id", "direction");

-- CreateIndex
CREATE UNIQUE INDEX "counterparties_company_id_registration_id_id_key" ON "counterparties"("company_id", "registration_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "transaction_categories_company_id_registration_id_id_key" ON "transaction_categories"("company_id", "registration_id", "id");

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_company_id_reversal_of_fkey" FOREIGN KEY ("company_id", "reversal_of") REFERENCES "financial_transactions"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_entries" ADD CONSTRAINT "transaction_entries_company_id_transaction_id_fkey" FOREIGN KEY ("company_id", "transaction_id") REFERENCES "financial_transactions"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_entries" ADD CONSTRAINT "transaction_entries_company_id_registration_id_account_id__fkey" FOREIGN KEY ("company_id", "registration_id", "account_id", "currency") REFERENCES "financial_accounts"("company_id", "registration_id", "id", "currency") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_entries" ADD CONSTRAINT "transaction_entries_company_id_registration_id_category_id_fkey" FOREIGN KEY ("company_id", "registration_id", "category_id") REFERENCES "transaction_categories"("company_id", "registration_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_entries" ADD CONSTRAINT "transaction_entries_company_id_registration_id_counterpart_fkey" FOREIGN KEY ("company_id", "registration_id", "counterparty_id") REFERENCES "counterparties"("company_id", "registration_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- One reversal per posted original.
CREATE UNIQUE INDEX financial_transactions_one_reversal ON financial_transactions (company_id, reversal_of)
  WHERE reversal_of IS NOT NULL;

ALTER TABLE financial_transactions ADD CHECK (
  type IN ('income','expense') AND status IN ('draft','pending','posted','cancelled') AND version > 0
  AND btrim(number) <> '' AND btrim(description) <> '' AND (posted_at IS NOT NULL) = (status = 'posted')
  AND reversal_of IS DISTINCT FROM id
);
ALTER TABLE transaction_entries ADD CHECK (
  direction IN ('income','expense') AND amount > 0 AND amount <> 'NaN'::numeric AND isfinite(date)
);

CREATE FUNCTION guard_transaction_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IN ('posted','cancelled') OR NEW.version <> OLD.version+1 OR
     (NEW.company_id,NEW.id,NEW.type,NEW.number,NEW.author_id,NEW.reversal_of) IS DISTINCT FROM
     (OLD.company_id,OLD.id,OLD.type,OLD.number,OLD.author_id,OLD.reversal_of) THEN
    RAISE EXCEPTION 'invalid transaction transition' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_update BEFORE UPDATE ON financial_transactions
  FOR EACH ROW EXECUTE FUNCTION guard_transaction_update();
CREATE TRIGGER preserve_history BEFORE DELETE OR TRUNCATE ON financial_transactions
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();
CREATE TRIGGER preserve_entry_history BEFORE TRUNCATE ON transaction_entries
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();

-- Entries are assembled before the header becomes final and never change afterwards.
CREATE FUNCTION guard_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE header financial_transactions;
BEGIN
  SELECT * INTO header FROM financial_transactions
    WHERE company_id = COALESCE(NEW.company_id, OLD.company_id)
      AND id = COALESCE(NEW.transaction_id, OLD.transaction_id) FOR UPDATE;
  IF header.status IN ('posted','cancelled') OR TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'transaction entries are immutable' USING ERRCODE='23514';
  END IF;
  IF (header.reversal_of IS NULL) <> (NEW.direction = header.type) THEN
    RAISE EXCEPTION 'entry direction' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS (SELECT FROM opening_balances o WHERE o.company_id = NEW.company_id
      AND o.account_id = NEW.account_id AND o.opening_date <= NEW.date) THEN
    RAISE EXCEPTION 'entry precedes the opening balance' USING ERRCODE='23514';
  END IF;
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (SELECT FROM transaction_categories c
      WHERE c.company_id = NEW.company_id AND c.id = NEW.category_id AND c.direction = header.type) THEN
    RAISE EXCEPTION 'category direction' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_entry BEFORE INSERT OR UPDATE OR DELETE ON transaction_entries
  FOR EACH ROW EXECUTE FUNCTION guard_entry();

CREATE FUNCTION check_transaction_shape() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line transaction_entries;
BEGIN
  IF (SELECT count(*) FROM transaction_entries
      WHERE company_id = NEW.company_id AND transaction_id = NEW.id) <> 1 THEN
    RAISE EXCEPTION 'income and expense have exactly one entry' USING ERRCODE='23514';
  END IF;
  IF NEW.reversal_of IS NOT NULL THEN
    SELECT * INTO line FROM transaction_entries
      WHERE company_id = NEW.company_id AND transaction_id = NEW.id;
    -- A deferred trigger sees the inserted row image, so the final status is read again.
    IF (SELECT status FROM financial_transactions WHERE company_id = NEW.company_id AND id = NEW.id)
        <> 'posted' OR NOT EXISTS (
      SELECT FROM financial_transactions original
      JOIN transaction_entries source
        ON source.company_id = original.company_id AND source.transaction_id = original.id
      WHERE original.company_id = NEW.company_id AND original.id = NEW.reversal_of
        AND original.status = 'posted' AND original.reversal_of IS NULL AND original.type = NEW.type
        AND (source.registration_id, source.account_id, source.currency, source.amount,
             source.category_id, source.counterparty_id)
          IS NOT DISTINCT FROM
            (line.registration_id, line.account_id, line.currency, line.amount,
             line.category_id, line.counterparty_id)
        AND source.direction <> line.direction AND source.date <= line.date
    ) THEN
      RAISE EXCEPTION 'reversal must mirror a posted original' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER transaction_shape AFTER INSERT OR UPDATE ON financial_transactions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_transaction_shape();

-- After the first posted entry the opening balance is frozen.
CREATE FUNCTION guard_used_opening() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.opening_date, NEW.amount, NEW.source) IS DISTINCT FROM (OLD.opening_date, OLD.amount, OLD.source)
     AND EXISTS (SELECT FROM transaction_entries e JOIN financial_transactions t
       ON t.company_id = e.company_id AND t.id = e.transaction_id
       WHERE e.company_id = OLD.company_id AND e.account_id = OLD.account_id
         AND (t.status = 'posted' OR (t.status <> 'cancelled' AND e.date < NEW.opening_date))) THEN
    RAISE EXCEPTION 'opening balance is in use' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_used_opening BEFORE UPDATE ON opening_balances
  FOR EACH ROW EXECUTE FUNCTION guard_used_opening();

CREATE FUNCTION guard_used_category() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.direction <> OLD.direction AND EXISTS (SELECT FROM transaction_entries
      WHERE company_id = OLD.company_id AND category_id = OLD.id) THEN
    RAISE EXCEPTION 'category direction is in use' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_used_category BEFORE UPDATE ON transaction_categories
  FOR EACH ROW EXECUTE FUNCTION guard_used_category();
COMMIT;
