import { randomBytes } from 'node:crypto';
import { Prisma } from '../../../prisma/generated/client';
import type {
  AccountBalance,
  Entry,
  EntryData,
  TransferData,
  Flow,
  Lookups,
} from '@/server/finance/journal-contracts';
import type { FinanceScope } from './finance-unit';
import type { Transaction } from './auth/storage';

// Time-ordered identifiers keep the newest entry of a day first in (date, id) order.
export function orderedId(now = Date.now()) {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(now, 0, 6);
  bytes[6] = 0x70 | (bytes[6] & 0x0f);
  bytes[8] = 0x80 | (bytes[8] & 0x3f);
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

const columns = Prisma.sql`
  e.id, t.version, t.number, t.type, e.direction, t.status,
  to_char(e.date,'YYYY-MM-DD') AS date, e.amount::text AS amount, e.currency::text AS currency,
  t.description, t.comment, e.account_id AS "accountId", a.name AS "accountName",
  e.category_id AS "categoryId", c.name AS "categoryName",
  e.counterparty_id AS "counterpartyId", p.name AS "counterpartyName",
  t.reversal_of IS NOT NULL AS "isReversal",
  EXISTS (SELECT 1 FROM financial_transactions r
          WHERE r.company_id=t.company_id AND r.reversal_of=t.id) AS reversed`;
const joins = Prisma.sql`
  FROM transaction_entries e
  JOIN financial_transactions t ON (t.company_id,t.id)=(e.company_id,e.transaction_id)
  JOIN financial_accounts a ON (a.company_id,a.id)=(e.company_id,e.account_id)
  LEFT JOIN transaction_categories c ON (c.company_id,c.id)=(e.company_id,e.category_id)
  LEFT JOIN counterparties p ON (p.company_id,p.id)=(e.company_id,e.counterparty_id)`;

function scoped({ companyId, registrationId }: FinanceScope) {
  return Prisma.sql`e.company_id=${companyId}::uuid AND e.registration_id=${registrationId}::uuid`;
}

export function journalRepository(tx: Transaction, scope: FinanceScope) {
  const { companyId, registrationId } = scope;
  return {
    list(take: number, after?: { date: string; id: string }) {
      return tx.$queryRaw<Entry[]>`SELECT ${columns} ${joins} WHERE ${scoped(scope)}
        ${after ? Prisma.sql`AND (e.date,e.id) < (${after.date}::date,${after.id}::uuid)` : Prisma.empty}
        ORDER BY e.date DESC, e.id DESC LIMIT ${take}`;
    },
    // Posted entries of a period, oldest first, for the spreadsheet export.
    exportRows(from: string, to: string) {
      return tx.$queryRaw<Entry[]>`SELECT ${columns} ${joins} WHERE ${scoped(scope)}
        AND t.status='posted' AND e.date BETWEEN ${from}::date AND ${to}::date
        ORDER BY e.date, e.id LIMIT 20000`;
    },
    async entry(id: string) {
      const [row] = await tx.$queryRaw<
        Entry[]
      >`SELECT ${columns} ${joins} WHERE ${scoped(scope)} AND e.id=${id}::uuid`;
      return row;
    },
    async lock(id: string) {
      const [row] = await tx.$queryRaw<{ transactionId: string }[]>`
        SELECT t.id AS "transactionId" FROM transaction_entries e
        JOIN financial_transactions t ON (t.company_id,t.id)=(e.company_id,e.transaction_id)
        WHERE ${scoped(scope)} AND e.id=${id}::uuid FOR UPDATE OF t`;
      return row?.transactionId;
    },
    async lockAccount(accountId: string) {
      // NO KEY UPDATE serializes postings on one account so balance checks cannot race.
      const [row] = await tx.$queryRaw<{ archived: boolean; openingDate: string }[]>`
        SELECT a.archived, to_char(o.opening_date,'YYYY-MM-DD') AS "openingDate"
        FROM financial_accounts a JOIN opening_balances o ON (o.company_id,o.account_id)=(a.company_id,a.id)
        WHERE a.company_id=${companyId}::uuid AND a.registration_id=${registrationId}::uuid
          AND a.id=${accountId}::uuid FOR NO KEY UPDATE OF a`;
      return row;
    },
    // Current balance of one account: its opening plus every posted signed entry.
    async accountBalance(accountId: string) {
      const [row] = await tx.$queryRaw<{ balance: string }[]>`
        SELECT (o.amount + COALESCE((
          SELECT SUM(CASE WHEN e.direction='income' THEN e.amount ELSE -e.amount END)
          FROM transaction_entries e
          JOIN financial_transactions t ON (t.company_id,t.id)=(e.company_id,e.transaction_id)
          WHERE e.company_id=o.company_id AND e.account_id=o.account_id AND t.status='posted'
        ),0))::numeric(40,2)::text AS balance
        FROM opening_balances o
        WHERE o.company_id=${companyId}::uuid AND o.account_id=${accountId}::uuid`;
      return row?.balance;
    },
    category(id: string) {
      return tx.transactionCategory.findFirst({
        where: { companyId, registrationId, id },
        select: { direction: true, archived: true },
      });
    },
    counterparty(id: string) {
      return tx.counterparty.findFirst({
        where: { companyId, registrationId, id },
        select: { archived: true },
      });
    },
    async create(input: {
      data: EntryData;
      authorId: string;
      currency: 'PRB' | 'MDL';
      reversalOf?: string;
      direction: 'income' | 'expense';
      now: Date;
    }) {
      const { data, authorId, currency, reversalOf, direction, now } = input;
      const transactionId = orderedId(+now);
      const entryId = orderedId(+now);
      const posted = data.status === 'posted';
      await tx.financialTransaction.create({
        data: {
          id: transactionId,
          companyId,
          type: data.type,
          number: 'TX-' + transactionId.replaceAll('-', '').slice(-16).toUpperCase(),
          status: posted ? 'draft' : 'pending',
          authorId,
          description: data.description,
          comment: data.comment,
          reversalOf,
        },
      });
      await tx.transactionEntry.create({
        data: {
          id: entryId,
          companyId,
          transactionId,
          registrationId,
          accountId: data.accountId,
          currency,
          date: new Date(data.date),
          direction,
          amount: data.amount,
          categoryId: data.categoryId,
          counterpartyId: data.counterpartyId,
        },
      });
      // The header becomes final only after its entry exists.
      if (posted)
        await tx.financialTransaction.update({
          where: { companyId_id: { companyId, id: transactionId } },
          data: { status: 'posted', version: 2, postedAt: now },
        });
      return { id: entryId, transactionId, version: posted ? 2 : 1 };
    },
    // One posted transaction with two entries; the shape is enforced again by the database.
    async createTransfer(input: {
      data: TransferData;
      authorId: string;
      currency: 'PRB' | 'MDL';
      now: Date;
    }) {
      const { data, authorId, currency, now } = input;
      const transactionId = orderedId(+now);
      const outId = orderedId(+now);
      const inId = orderedId(+now);
      await tx.financialTransaction.create({
        data: {
          id: transactionId,
          companyId,
          type: 'transfer',
          number: 'TX-' + transactionId.replaceAll('-', '').slice(-16).toUpperCase(),
          status: 'pending',
          authorId,
          description: data.description,
          comment: data.comment,
        },
      });
      for (const [id, accountId, direction] of [
        [outId, data.fromAccountId, 'expense'],
        [inId, data.toAccountId, 'income'],
      ] as const)
        await tx.transactionEntry.create({
          data: {
            id,
            companyId,
            transactionId,
            registrationId,
            accountId,
            currency,
            date: new Date(data.date),
            direction,
            amount: data.amount,
          },
        });
      await tx.financialTransaction.update({
        where: { companyId_id: { companyId, id: transactionId } },
        data: { status: 'posted', version: 2, postedAt: now },
      });
      return { id: outId, version: 2 };
    },
    async transition(
      transactionId: string,
      expectedVersion: number,
      status: 'posted' | 'cancelled',
      now: Date,
    ) {
      const result = await tx.financialTransaction.updateMany({
        where: { companyId, id: transactionId, version: expectedVersion },
        data: {
          status,
          version: expectedVersion + 1,
          postedAt: status === 'posted' ? now : null,
        },
      });
      return result.count === 1;
    },
    // Balance of every account at the date: its opening plus signed posted entries.
    balances(asOf: string) {
      return tx.$queryRaw<AccountBalance[]>`
        SELECT a.id, a.name, a.type, a.version, a.archived, a.bank, a.masked_number AS "maskedNumber",
          to_char(o.opening_date,'YYYY-MM-DD') AS "openingDate", o.amount::text AS "openingAmount",
          (CASE WHEN o.opening_date <= ${asOf}::date THEN o.amount ELSE 0 END
            + COALESCE(m.total,0))::numeric(40,2)::text AS balance
        FROM financial_accounts a
        JOIN opening_balances o ON (o.company_id,o.account_id)=(a.company_id,a.id)
        LEFT JOIN (
          SELECT e.account_id, SUM(CASE WHEN e.direction='income' THEN e.amount ELSE -e.amount END) AS total
          FROM transaction_entries e
          JOIN financial_transactions t ON (t.company_id,t.id)=(e.company_id,e.transaction_id)
          WHERE ${scoped(scope)} AND t.status='posted' AND e.date <= ${asOf}::date
          GROUP BY e.account_id
        ) m ON m.account_id=a.id
        WHERE a.company_id=${companyId}::uuid AND a.registration_id=${registrationId}::uuid
        ORDER BY a.name, a.id`;
    },
    // A reversal reduces the turnover of the original item instead of adding the opposite one.
    async flow(from: string, to: string) {
      const [row] = await tx.$queryRaw<Flow[]>`
        SELECT
          COALESCE(SUM(CASE WHEN t.type='income'
            THEN CASE WHEN t.reversal_of IS NULL THEN e.amount ELSE -e.amount END END),0)::numeric(40,2)::text AS income,
          COALESCE(SUM(CASE WHEN t.type='expense'
            THEN CASE WHEN t.reversal_of IS NULL THEN e.amount ELSE -e.amount END END),0)::numeric(40,2)::text AS expenses
        FROM transaction_entries e
        JOIN financial_transactions t ON (t.company_id,t.id)=(e.company_id,e.transaction_id)
        WHERE ${scoped(scope)} AND t.status='posted' AND e.date BETWEEN ${from}::date AND ${to}::date`;
      return row;
    },
    unconfirmed() {
      return tx.financialTransaction.count({
        where: {
          companyId,
          status: { in: ['draft', 'pending'] },
          entries: { some: { registrationId } },
        },
      });
    },
    async lookups(): Promise<Lookups> {
      const where = { companyId, registrationId };
      const order = [{ name: 'asc' as const }, { id: 'asc' as const }];
      const categories = await tx.transactionCategory.findMany({
        where,
        orderBy: order,
        take: 500,
        select: { id: true, name: true, direction: true, archived: true },
      });
      const counterparties = await tx.counterparty.findMany({
        where,
        orderBy: order,
        take: 500,
        select: { id: true, name: true, role: true, archived: true },
      });
      return {
        categories: categories.map((row) => ({
          ...row,
          direction: row.direction === 'income' ? 'income' : 'expense',
        })),
        counterparties,
      };
    },
  };
}
