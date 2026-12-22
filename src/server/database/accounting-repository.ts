import { Prisma } from '../../../prisma/generated/client';
import { fromMinor, minor } from '@/domain/finance/money';
import type {
  Account,
  AccountType,
  Entry,
  EntryLine,
  Ledger,
  Period,
  TrialBalance,
} from '@/server/finance/accounting-contracts';
import { orderedId } from './journal-repository';
import type { FinanceScope } from './finance-unit';
import type { Transaction } from './auth/storage';

const accountColumns = Prisma.sql`a.id, a.code, a.name, a.type, a.parent_id AS "parentId", a.posting, a.active`;
const periodColumns = Prisma.sql`p.id, to_char(p.start_date,'YYYY-MM-DD') AS start,
  to_char(p.end_date,'YYYY-MM-DD') AS "end", p.status, p.version`;
const entryColumns = Prisma.sql`e.id, e.period_id AS "periodId",
  to_char(e.operation_date,'YYYY-MM-DD') AS "operationDate", e.memo, e.status, e.kind,
  e.reversal_of AS "reversalOf", e.version`;

type EntryRow = Omit<Entry, 'lines'>;

// Debit-normal accounts grow with debits. The balance is signed in that account's own direction.
const debitNormal = (type: AccountType) => type === 'asset' || type === 'expense';

export function accountingRepository(tx: Transaction, { companyId, registrationId }: FinanceScope) {
  const at = Prisma.sql`company_id=${companyId}::uuid AND registration_id=${registrationId}::uuid`;
  async function linesOf(ids: string[]) {
    if (!ids.length) return new Map<string, EntryLine[]>();
    const rows = await tx.$queryRaw<(EntryLine & { entryId: string })[]>`
      SELECT entry_id AS "entryId", account_id AS "accountId", side, amount::text AS amount
      FROM journal_lines WHERE ${at} AND entry_id = ANY(${ids}::uuid[]) ORDER BY entry_id, line_no`;
    const byEntry = new Map<string, EntryLine[]>();
    for (const { entryId, ...line } of rows)
      byEntry.set(entryId, [...(byEntry.get(entryId) ?? []), line]);
    return byEntry;
  }
  const period = async (id: string) =>
    (
      await tx.$queryRaw<Period[]>`SELECT ${periodColumns} FROM accounting_periods p
        WHERE p.company_id=${companyId}::uuid AND p.registration_id=${registrationId}::uuid AND p.id=${id}::uuid`
    )[0];
  const account = async (id: string) =>
    (
      await tx.$queryRaw<Account[]>`SELECT ${accountColumns} FROM accounting_accounts a
        WHERE a.company_id=${companyId}::uuid AND a.registration_id=${registrationId}::uuid AND a.id=${id}::uuid`
    )[0];
  return {
    period,
    account,
    accounts: () =>
      tx.$queryRaw<Account[]>`SELECT ${accountColumns} FROM accounting_accounts a
        WHERE a.company_id=${companyId}::uuid AND a.registration_id=${registrationId}::uuid
        ORDER BY a.code`,
    periods: () =>
      tx.$queryRaw<Period[]>`SELECT ${periodColumns} FROM accounting_periods p
        WHERE p.company_id=${companyId}::uuid AND p.registration_id=${registrationId}::uuid
        ORDER BY p.start_date DESC`,
    async periodOn(day: string) {
      const [row] = await tx.$queryRaw<Period[]>`SELECT ${periodColumns} FROM accounting_periods p
        WHERE p.company_id=${companyId}::uuid AND p.registration_id=${registrationId}::uuid
          AND ${day}::date BETWEEN p.start_date AND p.end_date`;
      return row;
    },
    async entries(periodId?: string) {
      const rows = await tx.$queryRaw<EntryRow[]>`SELECT ${entryColumns} FROM journal_entries e
        WHERE e.company_id=${companyId}::uuid AND e.registration_id=${registrationId}::uuid
        ${periodId ? Prisma.sql`AND e.period_id=${periodId}::uuid` : Prisma.empty}
        ORDER BY e.operation_date DESC, e.id DESC LIMIT 500`;
      const lines = await linesOf(rows.map((row) => row.id));
      return rows.map((row): Entry => ({ ...row, lines: lines.get(row.id) ?? [] }));
    },
    async entry(id: string) {
      const [row] = await tx.$queryRaw<EntryRow[]>`SELECT ${entryColumns} FROM journal_entries e
        WHERE e.company_id=${companyId}::uuid AND e.registration_id=${registrationId}::uuid AND e.id=${id}::uuid`;
      if (!row) return undefined;
      return { ...row, lines: (await linesOf([id])).get(id) ?? [] } satisfies Entry;
    },
    async lockEntry(id: string) {
      const [row] = await tx.$queryRaw<{ version: number; status: string }[]>`
        SELECT version, status FROM journal_entries
        WHERE ${at} AND id=${id}::uuid FOR UPDATE`;
      return row;
    },
    async lockPeriod(id: string) {
      const [row] = await tx.$queryRaw<{ version: number; status: string }[]>`
        SELECT version, status FROM accounting_periods WHERE ${at} AND id=${id}::uuid FOR UPDATE`;
      return row;
    },
    async createAccount(data: {
      code: string;
      name: string;
      type: string;
      parentId?: string;
      posting: boolean;
    }) {
      const id = orderedId();
      await tx.$executeRaw`INSERT INTO accounting_accounts
        (id,company_id,registration_id,code,name,type,parent_id,posting)
        VALUES (${id}::uuid,${companyId}::uuid,${registrationId}::uuid,${data.code},${data.name},
          ${data.type},${data.parentId ?? null}::uuid,${data.posting})`;
      return id;
    },
    updateAccount: (id: string, name: string, active: boolean) =>
      tx.$executeRaw`UPDATE accounting_accounts SET name=${name}, active=${active}
        WHERE ${at} AND id=${id}::uuid`,
    async createPeriod(start: string, end: string) {
      const id = orderedId();
      await tx.$executeRaw`INSERT INTO accounting_periods
        (id,company_id,registration_id,start_date,end_date,status)
        VALUES (${id}::uuid,${companyId}::uuid,${registrationId}::uuid,${start}::date,${end}::date,'open')`;
      return id;
    },
    setPeriod: (id: string, expected: number, status: 'open' | 'closed') =>
      tx.$executeRaw`UPDATE accounting_periods SET status=${status}, version=version+1,
        closed_at=${status === 'closed' ? new Date() : null}
        WHERE ${at} AND id=${id}::uuid AND version=${expected}`,
    async createEntry(
      authorId: string,
      periodId: string,
      data: { operationDate: string; memo: string; lines: EntryLine[] },
      reversalOf?: string,
    ) {
      const id = orderedId();
      await tx.$executeRaw`INSERT INTO journal_entries
        (id,company_id,registration_id,period_id,operation_date,memo,status,kind,reversal_of,author_id)
        VALUES (${id}::uuid,${companyId}::uuid,${registrationId}::uuid,${periodId}::uuid,
          ${data.operationDate}::date,${data.memo},'draft',${reversalOf ? 'reversal' : 'manual'},
          ${reversalOf ?? null}::uuid,${authorId}::uuid)`;
      let lineNo = 0;
      for (const line of data.lines)
        await tx.$executeRaw`INSERT INTO journal_lines
          (company_id,registration_id,entry_id,line_no,account_id,side,amount)
          VALUES (${companyId}::uuid,${registrationId}::uuid,${id}::uuid,${++lineNo},
            ${line.accountId}::uuid,${line.side},${line.amount}::numeric)`;
      return id;
    },
    setEntry: (id: string, expected: number, status: 'posted' | 'void') =>
      tx.$executeRaw`UPDATE journal_entries SET status=${status}, version=version+1,
        posted_at=${status === 'posted' ? new Date() : null}
        WHERE ${at} AND id=${id}::uuid AND version=${expected}`,
    async trialBalance(periodRow: Period): Promise<TrialBalance> {
      const rows = await tx.$queryRaw<
        {
          accountId: string;
          code: string;
          name: string;
          type: AccountType;
          debit: string;
          credit: string;
        }[]
      >`SELECT a.id AS "accountId", a.code, a.name, a.type,
          COALESCE(sum(l.amount) FILTER (WHERE l.side='debit'),0)::numeric(40,2)::text AS debit,
          COALESCE(sum(l.amount) FILTER (WHERE l.side='credit'),0)::numeric(40,2)::text AS credit
        FROM accounting_accounts a
        JOIN journal_lines l ON (l.company_id,l.account_id)=(a.company_id,a.id)
        JOIN journal_entries e ON (e.company_id,e.id)=(l.company_id,l.entry_id)
        WHERE a.company_id=${companyId}::uuid AND a.registration_id=${registrationId}::uuid
          AND e.status='posted' AND e.operation_date BETWEEN ${periodRow.start}::date AND ${periodRow.end}::date
        GROUP BY a.id, a.code, a.name, a.type ORDER BY a.code`;
      const sum = (key: 'debit' | 'credit') =>
        fromMinor(rows.reduce((total, row) => total + minor(row[key]), 0n));
      return { period: periodRow, rows, totalDebit: sum('debit'), totalCredit: sum('credit') };
    },
    async ledger(periodRow: Period, accountRow: Account): Promise<Ledger> {
      const rows = await tx.$queryRaw<
        {
          entryId: string;
          operationDate: string;
          memo: string;
          side: 'debit' | 'credit';
          amount: string;
        }[]
      >`SELECT e.id AS "entryId", to_char(e.operation_date,'YYYY-MM-DD') AS "operationDate",
          e.memo, l.side, l.amount::text AS amount
        FROM journal_lines l JOIN journal_entries e ON (e.company_id,e.id)=(l.company_id,l.entry_id)
        WHERE l.company_id=${companyId}::uuid AND l.registration_id=${registrationId}::uuid
          AND l.account_id=${accountRow.id}::uuid AND e.status='posted'
          AND e.operation_date BETWEEN ${periodRow.start}::date AND ${periodRow.end}::date
        ORDER BY e.operation_date, e.id, l.line_no`;
      const sign = debitNormal(accountRow.type) ? 1n : -1n;
      // Turnover of earlier periods is carried in, so a balance-sheet account keeps its balance.
      const [before] = await tx.$queryRaw<{ net: string }[]>`
        SELECT COALESCE(sum(CASE l.side WHEN 'debit' THEN l.amount ELSE -l.amount END),0)::numeric(40,2)::text AS net
        FROM journal_lines l JOIN journal_entries e ON (e.company_id,e.id)=(l.company_id,l.entry_id)
        WHERE l.company_id=${companyId}::uuid AND l.registration_id=${registrationId}::uuid
          AND l.account_id=${accountRow.id}::uuid AND e.status='posted'
          AND e.operation_date < ${periodRow.start}::date`;
      const opening = minor(before.net) * sign;
      let running = opening;
      const result = rows.map((row) => {
        running += (row.side === 'debit' ? 1n : -1n) * minor(row.amount) * sign;
        return { ...row, balance: fromMinor(running) };
      });
      return {
        account: accountRow,
        period: periodRow,
        opening: fromMinor(opening),
        rows: result,
        balance: fromMinor(running),
      };
    },
  };
}
