import { Prisma } from '../../../prisma/generated/client';
import type { Invoice, InvoiceData, InvoiceState } from '@/server/finance/invoice-contracts';
import { fromMinor, minor } from '@/domain/finance/money';
import { orderedId } from './journal-repository';
import type { FinanceScope } from './finance-unit';
import type { Transaction } from './auth/storage';

type Row = Omit<Invoice, 'state'>;

// Paid money counts only posted payments that were not reversed.
const columns = Prisma.sql`
  i.id, i.version, i.direction, i.number, i.counterparty_id AS "counterpartyId",
  c.name AS "counterpartyName", to_char(i.issue_date,'YYYY-MM-DD') AS "issueDate",
  to_char(i.due_date,'YYYY-MM-DD') AS "dueDate", i.amount::text AS amount,
  COALESCE((SELECT sum(p.amount) FROM invoice_payments p
    JOIN financial_transactions t ON (t.company_id,t.id)=(p.company_id,p.transaction_id)
    WHERE (p.company_id,p.invoice_id)=(i.company_id,i.id) AND t.status='posted'
      AND NOT EXISTS (SELECT 1 FROM financial_transactions r
        WHERE r.company_id=t.company_id AND r.reversal_of=t.id)),0)::numeric(40,2)::text AS paid,
  i.currency::text AS currency, i.description, i.status`;
const from = Prisma.sql`FROM invoices i
  JOIN counterparties c ON (c.company_id,c.registration_id,c.id)=(i.company_id,i.registration_id,i.counterparty_id)`;

export function invoiceState(
  row: Pick<Row, 'status' | 'amount' | 'paid' | 'dueDate'>,
  today: string,
): InvoiceState {
  if (row.status === 'cancelled') return 'cancelled';
  const remaining = minor(row.amount) - minor(row.paid);
  const state: InvoiceState = remaining <= 0n ? 'paid' : minor(row.paid) > 0n ? 'partial' : 'open';
  return state !== 'paid' && row.dueDate < today ? 'overdue' : state;
}

export function invoiceRepository(tx: Transaction, { companyId, registrationId }: FinanceScope) {
  const scoped = Prisma.sql`i.company_id=${companyId}::uuid AND i.registration_id=${registrationId}::uuid`;
  const finish =
    (today: string) =>
    (row: Row): Invoice => ({
      ...row,
      remaining: fromMinor(minor(row.amount) - minor(row.paid)),
      state: invoiceState(row, today),
    });
  return {
    async list(today: string, direction?: 'outgoing' | 'incoming') {
      const rows = await tx.$queryRaw<Row[]>`SELECT ${columns} ${from} WHERE ${scoped}
        ${direction ? Prisma.sql`AND i.direction=${direction}` : Prisma.empty}
        ORDER BY i.due_date, i.number, i.id LIMIT 500`;
      return rows.map(finish(today));
    },
    async get(id: string, today: string) {
      const [row] = await tx.$queryRaw<
        Row[]
      >`SELECT ${columns} ${from} WHERE ${scoped} AND i.id=${id}::uuid`;
      return row ? finish(today)(row) : undefined;
    },
    async lock(id: string) {
      const [row] = await tx.$queryRaw<{ version: number; status: string }[]>`
        SELECT i.version, i.status FROM invoices i WHERE ${scoped} AND i.id=${id}::uuid FOR UPDATE`;
      return row;
    },
    // The invoice a payment is about, locked so two payments cannot exceed it together.
    async forPayment(id: string) {
      const [row] = await tx.$queryRaw<
        {
          direction: 'outgoing' | 'incoming';
          status: string;
          amount: string;
          counterpartyId: string;
          committed: string;
        }[]
      >`SELECT i.direction, i.status, i.amount::text AS amount, i.counterparty_id AS "counterpartyId",
          COALESCE((SELECT sum(p.amount) FROM invoice_payments p
            JOIN financial_transactions t ON (t.company_id,t.id)=(p.company_id,p.transaction_id)
            WHERE (p.company_id,p.invoice_id)=(i.company_id,i.id) AND t.status<>'cancelled'
              AND NOT EXISTS (SELECT 1 FROM financial_transactions r
                WHERE r.company_id=t.company_id AND r.reversal_of=t.id)),0)::numeric(40,2)::text AS committed
        FROM invoices i WHERE ${scoped} AND i.id=${id}::uuid FOR UPDATE`;
      return row;
    },
    counterparty(id: string) {
      return tx.counterparty.findFirst({
        where: { companyId, registrationId, id },
        select: { archived: true, role: true },
      });
    },
    async nextNumber(year: string) {
      const [row] = await tx.$queryRaw<{ n: bigint }[]>`
        SELECT count(*)::bigint AS n FROM invoices i
        WHERE ${scoped} AND i.direction='outgoing' AND i.number LIKE ${'INV-' + year + '-%'}`;
      return `INV-${year}-${String(Number(row.n) + 1).padStart(4, '0')}`;
    },
    async activePayments(id: string) {
      const [row] = await tx.$queryRaw<{ n: bigint }[]>`
        SELECT count(*)::bigint AS n FROM invoice_payments p
        JOIN financial_transactions t ON (t.company_id,t.id)=(p.company_id,p.transaction_id)
        WHERE p.company_id=${companyId}::uuid AND p.invoice_id=${id}::uuid AND t.status<>'cancelled'
          AND NOT EXISTS (SELECT 1 FROM financial_transactions r
            WHERE r.company_id=t.company_id AND r.reversal_of=t.id)`;
      return Number(row.n);
    },
    async create(input: {
      data: InvoiceData & { number: string };
      authorId: string;
      currency: 'PRB' | 'MDL';
      now: Date;
    }) {
      const { data, authorId, currency, now } = input;
      const id = orderedId(+now);
      await tx.invoice.create({
        data: {
          id,
          companyId,
          registrationId,
          direction: data.direction,
          number: data.number,
          counterpartyId: data.counterpartyId,
          issueDate: new Date(data.issueDate),
          dueDate: new Date(data.dueDate),
          amount: data.amount,
          currency,
          description: data.description,
          status: 'open',
          authorId,
        },
      });
      return { id, version: 1 };
    },
    async cancel(id: string, expectedVersion: number) {
      const result = await tx.invoice.updateMany({
        where: { companyId, id, version: expectedVersion, status: 'open' },
        data: { status: 'cancelled', version: expectedVersion + 1 },
      });
      return result.count === 1;
    },
    // Links a posted or pending journal entry to the invoice it settles.
    async linkPayment(invoiceId: string, transactionId: string, amount: string) {
      await tx.invoicePayment.create({ data: { companyId, invoiceId, transactionId, amount } });
    },
  };
}
