-- Invoices and the payments that settle them. A payment is a posted income or expense entry.
BEGIN;
-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "direction" TEXT NOT NULL,
    "number" VARCHAR(60) NOT NULL,
    "counterparty_id" UUID NOT NULL,
    "issue_date" DATE NOT NULL,
    "due_date" DATE NOT NULL,
    "amount" DECIMAL(17,2) NOT NULL,
    "currency" "Currency" NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "status" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateTable
CREATE TABLE "invoice_payments" (
    "company_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "amount" DECIMAL(17,2) NOT NULL,

    CONSTRAINT "invoice_payments_pkey" PRIMARY KEY ("company_id","transaction_id")
);

-- CreateIndex
CREATE INDEX "invoices_company_id_registration_id_direction_due_date_idx" ON "invoices"("company_id", "registration_id", "direction", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_company_id_registration_id_direction_number_key" ON "invoices"("company_id", "registration_id", "direction", "number");

-- CreateIndex
CREATE INDEX "invoice_payments_company_id_invoice_id_idx" ON "invoice_payments"("company_id", "invoice_id");

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_company_id_registration_id_counterparty_id_fkey" FOREIGN KEY ("company_id", "registration_id", "counterparty_id") REFERENCES "counterparties"("company_id", "registration_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_company_id_invoice_id_fkey" FOREIGN KEY ("company_id", "invoice_id") REFERENCES "invoices"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_company_id_transaction_id_fkey" FOREIGN KEY ("company_id", "transaction_id") REFERENCES "financial_transactions"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE invoices ADD CONSTRAINT invoices_shape_check CHECK (
  direction IN ('outgoing','incoming') AND status IN ('open','cancelled') AND version > 0
  AND amount > 0 AND amount <> 'NaN'::numeric AND btrim(number) <> '' AND btrim(description) <> ''
  AND isfinite(issue_date) AND isfinite(due_date) AND due_date >= issue_date
);
ALTER TABLE invoice_payments ADD CONSTRAINT invoice_payments_amount_check CHECK (
  amount > 0 AND amount <> 'NaN'::numeric
);

-- An invoice keeps its content for good; only cancellation (with the version) may change.
CREATE FUNCTION guard_invoice_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'cancelled' OR NEW.version <> OLD.version + 1 OR
     (NEW.company_id,NEW.id,NEW.registration_id,NEW.direction,NEW.number,NEW.counterparty_id,
      NEW.issue_date,NEW.due_date,NEW.amount,NEW.currency,NEW.description,NEW.author_id)
     IS DISTINCT FROM
     (OLD.company_id,OLD.id,OLD.registration_id,OLD.direction,OLD.number,OLD.counterparty_id,
      OLD.issue_date,OLD.due_date,OLD.amount,OLD.currency,OLD.description,OLD.author_id) THEN
    RAISE EXCEPTION 'invalid invoice change' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_invoice_update BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION guard_invoice_update();
CREATE TRIGGER preserve_invoices BEFORE DELETE OR TRUNCATE ON invoices
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();
CREATE TRIGGER preserve_invoice_payments BEFORE UPDATE OR DELETE OR TRUNCATE ON invoice_payments
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();

-- A payment must be the same kind of money as the invoice and never exceed it.
CREATE FUNCTION guard_invoice_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invoice invoices;
  kind text;
  paid numeric;
BEGIN
  SELECT * INTO invoice FROM invoices WHERE company_id = NEW.company_id AND id = NEW.invoice_id FOR UPDATE;
  SELECT type INTO kind FROM financial_transactions WHERE company_id = NEW.company_id AND id = NEW.transaction_id;
  IF invoice.status <> 'open'
     OR kind IS DISTINCT FROM (CASE invoice.direction WHEN 'outgoing' THEN 'income' ELSE 'expense' END) THEN
    RAISE EXCEPTION 'invoice payment does not fit the invoice' USING ERRCODE='23514';
  END IF;
  SELECT COALESCE(sum(p.amount),0) INTO paid FROM invoice_payments p
    JOIN financial_transactions t ON t.company_id = p.company_id AND t.id = p.transaction_id
    WHERE p.company_id = NEW.company_id AND p.invoice_id = NEW.invoice_id
      AND t.status <> 'cancelled'
      AND NOT EXISTS (SELECT FROM financial_transactions r
        WHERE r.company_id = t.company_id AND r.reversal_of = t.id);
  IF paid + NEW.amount > invoice.amount THEN
    RAISE EXCEPTION 'invoice overpaid' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_invoice_payment BEFORE INSERT ON invoice_payments
  FOR EACH ROW EXECUTE FUNCTION guard_invoice_payment();

COMMIT;
