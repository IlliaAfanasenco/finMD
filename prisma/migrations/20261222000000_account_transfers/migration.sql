-- A transfer moves money between two accounts of one registration: one posted transaction with
-- exactly two immutable entries (expense on the source, income on the destination).
BEGIN;

DO $$
DECLARE name text;
BEGIN
  SELECT conname INTO name FROM pg_constraint
   WHERE conrelid = 'financial_transactions'::regclass AND contype = 'c'
     AND pg_get_constraintdef(oid) LIKE '%reversal_of%';
  EXECUTE format('ALTER TABLE financial_transactions DROP CONSTRAINT %I', name);
END $$;
ALTER TABLE financial_transactions ADD CONSTRAINT financial_transactions_shape_check CHECK (
  type IN ('income','expense','transfer') AND status IN ('draft','pending','posted','cancelled') AND version > 0
  AND btrim(number) <> '' AND btrim(description) <> '' AND (posted_at IS NOT NULL) = (status = 'posted')
  AND reversal_of IS DISTINCT FROM id
);

CREATE OR REPLACE FUNCTION guard_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE header financial_transactions;
BEGIN
  SELECT * INTO header FROM financial_transactions
    WHERE company_id = COALESCE(NEW.company_id, OLD.company_id)
      AND id = COALESCE(NEW.transaction_id, OLD.transaction_id) FOR UPDATE;
  IF header.status IN ('posted','cancelled') OR TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'transaction entries are immutable' USING ERRCODE='23514';
  END IF;
  IF header.type <> 'transfer' AND (header.reversal_of IS NULL) <> (NEW.direction = header.type) THEN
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

CREATE OR REPLACE FUNCTION check_transaction_shape() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line transaction_entries;
  entries integer;
BEGIN
  SELECT count(*) INTO entries FROM transaction_entries
    WHERE company_id = NEW.company_id AND transaction_id = NEW.id;
  IF NEW.type = 'transfer' THEN
    IF NEW.reversal_of IS NOT NULL OR entries <> 2 OR NOT EXISTS (
      SELECT FROM transaction_entries source
      JOIN transaction_entries target
        ON target.company_id = source.company_id AND target.transaction_id = source.transaction_id
      WHERE source.company_id = NEW.company_id AND source.transaction_id = NEW.id
        AND source.direction = 'expense' AND target.direction = 'income'
        AND source.account_id <> target.account_id
        AND (source.registration_id, source.currency, source.amount, source.date)
          = (target.registration_id, target.currency, target.amount, target.date)
        AND source.category_id IS NULL AND target.category_id IS NULL
        AND source.counterparty_id IS NULL AND target.counterparty_id IS NULL
    ) THEN
      RAISE EXCEPTION 'a transfer has two matching entries between different accounts'
        USING ERRCODE='23514';
    END IF;
    RETURN NULL;
  END IF;
  IF entries <> 1 THEN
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

COMMIT;
