-- Pro bookkeeping: chart of accounts, periods and double-entry journal. The database refuses
-- unbalanced, backdated-into-closed-period or edited posted entries, whoever sends them.
BEGIN;
Loaded Prisma config from prisma.config.ts.

-- CreateTable
CREATE TABLE "accounting_accounts" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "type" TEXT NOT NULL,
    "parent_id" UUID,
    "posting" BOOLEAN NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "accounting_accounts_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateTable
CREATE TABLE "accounting_periods" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "accounting_periods_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "operation_date" DATE NOT NULL,
    "memo" VARCHAR(200) NOT NULL,
    "status" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reversal_of" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "posted_at" TIMESTAMPTZ(3),

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateTable
CREATE TABLE "journal_lines" (
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "line_no" SMALLINT NOT NULL,
    "account_id" UUID NOT NULL,
    "side" TEXT NOT NULL,
    "amount" DECIMAL(17,2) NOT NULL,

    CONSTRAINT "journal_lines_pkey" PRIMARY KEY ("company_id","entry_id","line_no")
);

-- CreateIndex
CREATE UNIQUE INDEX "accounting_accounts_company_id_registration_id_id_key" ON "accounting_accounts"("company_id", "registration_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "accounting_accounts_company_id_registration_id_code_key" ON "accounting_accounts"("company_id", "registration_id", "code");

-- CreateIndex
CREATE INDEX "accounting_periods_company_id_registration_id_start_date_idx" ON "accounting_periods"("company_id", "registration_id", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "accounting_periods_company_id_registration_id_id_key" ON "accounting_periods"("company_id", "registration_id", "id");

-- CreateIndex
CREATE INDEX "journal_entries_company_id_registration_id_period_id_operat_idx" ON "journal_entries"("company_id", "registration_id", "period_id", "operation_date");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_company_id_registration_id_id_key" ON "journal_entries"("company_id", "registration_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_company_id_reversal_of_key" ON "journal_entries"("company_id", "reversal_of");

-- CreateIndex
CREATE INDEX "journal_lines_company_id_registration_id_account_id_idx" ON "journal_lines"("company_id", "registration_id", "account_id");

-- AddForeignKey
ALTER TABLE "accounting_accounts" ADD CONSTRAINT "accounting_accounts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "accounting_accounts" ADD CONSTRAINT "accounting_accounts_company_id_registration_id_parent_id_fkey" FOREIGN KEY ("company_id", "registration_id", "parent_id") REFERENCES "accounting_accounts"("company_id", "registration_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "accounting_periods" ADD CONSTRAINT "accounting_periods_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_company_id_registration_id_period_id_fkey" FOREIGN KEY ("company_id", "registration_id", "period_id") REFERENCES "accounting_periods"("company_id", "registration_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_company_id_reversal_of_fkey" FOREIGN KEY ("company_id", "reversal_of") REFERENCES "journal_entries"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_company_id_registration_id_entry_id_fkey" FOREIGN KEY ("company_id", "registration_id", "entry_id") REFERENCES "journal_entries"("company_id", "registration_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_company_id_registration_id_account_id_fkey" FOREIGN KEY ("company_id", "registration_id", "account_id") REFERENCES "accounting_accounts"("company_id", "registration_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE accounting_accounts ADD CONSTRAINT accounting_accounts_shape_check CHECK (
  btrim(code) <> '' AND btrim(name) <> ''
  AND type IN ('asset','liability','equity','revenue','expense')
  AND (parent_id IS NULL OR parent_id <> id)
);
ALTER TABLE accounting_periods ADD CONSTRAINT accounting_periods_shape_check CHECK (
  start_date <= end_date AND status IN ('open','closed') AND version > 0
  AND ((status = 'closed') = (closed_at IS NOT NULL))
);
ALTER TABLE journal_entries ADD CONSTRAINT journal_entries_shape_check CHECK (
  btrim(memo) <> '' AND status IN ('draft','posted','void') AND kind IN ('manual','reversal')
  AND (kind = 'reversal') = (reversal_of IS NOT NULL) AND version > 0
  AND ((status = 'posted') = (posted_at IS NOT NULL))
);
ALTER TABLE journal_lines ADD CONSTRAINT journal_lines_shape_check CHECK (
  side IN ('debit','credit') AND amount > 0 AND line_no > 0
);

-- Accounts: identity, type and the posting flag never change; a name and the active flag may.
CREATE FUNCTION guard_accounting_account() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent accounting_accounts;
BEGIN
  IF TG_OP = 'UPDATE' AND
     (NEW.company_id,NEW.registration_id,NEW.id,NEW.code,NEW.type,NEW.parent_id,NEW.posting)
     IS DISTINCT FROM
     (OLD.company_id,OLD.registration_id,OLD.id,OLD.code,OLD.type,OLD.parent_id,OLD.posting) THEN
    RAISE EXCEPTION 'invalid account change' USING ERRCODE='23514';
  END IF;
  IF TG_OP = 'INSERT' AND NEW.parent_id IS NOT NULL THEN
    SELECT * INTO parent FROM accounting_accounts
      WHERE company_id = NEW.company_id AND id = NEW.parent_id;
    IF NOT FOUND OR parent.posting OR parent.type <> NEW.type THEN
      RAISE EXCEPTION 'a parent must be a group account of the same type' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_accounting_account BEFORE INSERT OR UPDATE ON accounting_accounts
  FOR EACH ROW EXECUTE FUNCTION guard_accounting_account();

-- Periods: no overlap inside a registration, dates fixed, a period closes only when no draft is left.
CREATE FUNCTION guard_accounting_period() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'open' THEN
      RAISE EXCEPTION 'a period starts open' USING ERRCODE='23514';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.company_id::text || NEW.registration_id::text, 0));
    IF EXISTS (SELECT 1 FROM accounting_periods p
        WHERE p.company_id = NEW.company_id AND p.registration_id = NEW.registration_id
          AND p.start_date <= NEW.end_date AND p.end_date >= NEW.start_date) THEN
      RAISE EXCEPTION 'periods overlap' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.version <> OLD.version + 1 OR
     (NEW.company_id,NEW.registration_id,NEW.id,NEW.start_date,NEW.end_date)
     IS DISTINCT FROM (OLD.company_id,OLD.registration_id,OLD.id,OLD.start_date,OLD.end_date) THEN
    RAISE EXCEPTION 'invalid period change' USING ERRCODE='23514';
  END IF;
  IF NEW.status = 'closed' AND OLD.status = 'open' AND EXISTS (
      SELECT 1 FROM journal_entries e WHERE e.company_id = NEW.company_id
        AND e.period_id = NEW.id AND e.status = 'draft') THEN
    RAISE EXCEPTION 'the period still has drafts' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_accounting_period BEFORE INSERT OR UPDATE ON accounting_periods
  FOR EACH ROW EXECUTE FUNCTION guard_accounting_period();

-- Entries: born as drafts inside their period; posting checks balance, accounts and the open period;
-- after that nothing changes. A reversal posts the mirror image of a posted entry, once.
CREATE FUNCTION guard_journal_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  period accounting_periods;
  original journal_entries;
  debit numeric; credit numeric; n integer; bad integer;
BEGIN
  SELECT * INTO period FROM accounting_periods
    WHERE company_id = NEW.company_id AND id = NEW.period_id;
  IF NEW.operation_date < period.start_date OR NEW.operation_date > period.end_date THEN
    RAISE EXCEPTION 'the date is outside the period' USING ERRCODE='23514';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'an entry starts as a draft' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.status <> 'draft' THEN
    RAISE EXCEPTION 'posted and void entries cannot change' USING ERRCODE='23514';
  END IF;
  IF NEW.version <> OLD.version + 1 OR
     (NEW.company_id,NEW.registration_id,NEW.id,NEW.period_id,NEW.operation_date,NEW.memo,NEW.kind,NEW.reversal_of,NEW.author_id)
     IS DISTINCT FROM
     (OLD.company_id,OLD.registration_id,OLD.id,OLD.period_id,OLD.operation_date,OLD.memo,OLD.kind,OLD.reversal_of,OLD.author_id) THEN
    RAISE EXCEPTION 'invalid entry change' USING ERRCODE='23514';
  END IF;
  IF NEW.status = 'posted' THEN
    IF period.status <> 'open' THEN
      RAISE EXCEPTION 'the period is closed' USING ERRCODE='23514';
    END IF;
    SELECT count(*),
           coalesce(sum(amount) FILTER (WHERE side = 'debit'), 0),
           coalesce(sum(amount) FILTER (WHERE side = 'credit'), 0),
           count(*) FILTER (WHERE NOT (a.active AND a.posting))
      INTO n, debit, credit, bad
      FROM journal_lines l JOIN accounting_accounts a
        ON (a.company_id, a.id) = (l.company_id, l.account_id)
      WHERE l.company_id = NEW.company_id AND l.entry_id = NEW.id;
    IF n < 2 OR debit <> credit OR bad > 0 THEN
      RAISE EXCEPTION 'the entry is not balanced or uses an unavailable account' USING ERRCODE='23514';
    END IF;
    IF NEW.reversal_of IS NOT NULL THEN
      SELECT * INTO original FROM journal_entries
        WHERE company_id = NEW.company_id AND id = NEW.reversal_of;
      IF original.status <> 'posted' OR original.kind <> 'manual'
         OR original.registration_id <> NEW.registration_id THEN
        RAISE EXCEPTION 'only a posted manual entry can be reversed' USING ERRCODE='23514';
      END IF;
      IF EXISTS (
        (SELECT account_id, amount, side FROM journal_lines
           WHERE company_id = NEW.company_id AND entry_id = NEW.reversal_of
         EXCEPT ALL
         SELECT account_id, amount, CASE side WHEN 'debit' THEN 'credit' ELSE 'debit' END
           FROM journal_lines WHERE company_id = NEW.company_id AND entry_id = NEW.id)
        UNION ALL
        (SELECT account_id, amount, CASE side WHEN 'debit' THEN 'credit' ELSE 'debit' END
           FROM journal_lines WHERE company_id = NEW.company_id AND entry_id = NEW.id
         EXCEPT ALL
         SELECT account_id, amount, side FROM journal_lines
           WHERE company_id = NEW.company_id AND entry_id = NEW.reversal_of)
      ) THEN
        RAISE EXCEPTION 'a reversal must mirror the original lines' USING ERRCODE='23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_journal_entry BEFORE INSERT OR UPDATE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION guard_journal_entry();

-- Lines are written once, while their entry is a draft, in the entry's registration.
CREATE FUNCTION guard_journal_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE entry_status text; account_posting boolean;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'journal lines are append-only' USING ERRCODE='23514';
  END IF;
  SELECT status INTO entry_status FROM journal_entries
    WHERE company_id = NEW.company_id AND id = NEW.entry_id;
  IF entry_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'lines can only be added to a draft' USING ERRCODE='23514';
  END IF;
  SELECT posting INTO account_posting FROM accounting_accounts
    WHERE company_id = NEW.company_id AND id = NEW.account_id;
  IF account_posting IS NOT TRUE THEN
    RAISE EXCEPTION 'only posting accounts take lines' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_journal_line BEFORE INSERT OR UPDATE OR DELETE ON journal_lines
  FOR EACH ROW EXECUTE FUNCTION guard_journal_line();

CREATE TRIGGER preserve_accounting_accounts BEFORE DELETE OR TRUNCATE ON accounting_accounts
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();
CREATE TRIGGER preserve_accounting_periods BEFORE DELETE OR TRUNCATE ON accounting_periods
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();
CREATE TRIGGER preserve_journal_entries BEFORE DELETE OR TRUNCATE ON journal_entries
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();
CREATE TRIGGER preserve_journal_lines BEFORE DELETE OR TRUNCATE ON journal_lines
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();

COMMIT;
