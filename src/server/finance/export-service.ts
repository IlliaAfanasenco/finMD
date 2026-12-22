import { z } from 'zod';
import { isCalendarDate } from '@/domain/finance/calendar';
import { runFinance } from '@/server/database/finance-unit';
import type { Database } from '@/server/database/auth/storage';
import { journalRepository } from '@/server/database/journal-repository';
import { FinanceFailure } from './contracts';

const uuid = z.uuid().toLowerCase();
const date = z.string().refine(isCalendarDate);
export const exportQuery = z
  .strictObject({
    companyId: uuid,
    registrationId: uuid,
    jurisdiction: z.enum(['PMR', 'MOLDOVA']),
    from: date,
    to: date,
  })
  .refine((q) => q.from <= q.to);

// A cell that a spreadsheet could read as a formula is turned into plain text.
export function csvCell(value: string | number | null) {
  let text = value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n;]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

const header = [
  'date',
  'number',
  'type',
  'direction',
  'status',
  'account',
  'category',
  'counterparty',
  'description',
  'amount',
  'currency',
];

export function createExportService(db: Database) {
  return async (secret: string, input: unknown) => {
    const parsed = exportQuery.safeParse(input);
    if (!parsed.success) throw new FinanceFailure(400, 'invalid');
    const q = parsed.data;
    const request = { scope: q, required: ['finance.export' as const], action: 'finance.export' };
    return runFinance(db, secret, request, async (tx) => {
      const rows = await journalRepository(tx, q).exportRows(q.from, q.to);
      const lines = rows.map((row) => {
        // The amount is generated here from digits, so it stays a real number in the sheet.
        const amount = (row.direction === 'expense' ? '-' : '') + row.amount;
        const cells = [
          row.date,
          row.number,
          row.type,
          row.direction,
          row.status,
          row.accountName,
          row.categoryName,
          row.counterpartyName,
          row.description,
          row.currency,
        ].map(csvCell);
        cells.splice(9, 0, amount);
        return cells.join(',');
      });
      // The BOM lets Excel read the UTF-8 text correctly.
      return '\uFEFF' + [header.join(','), ...lines].join('\r\n') + '\r\n';
    });
  };
}
