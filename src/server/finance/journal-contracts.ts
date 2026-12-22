import { z } from 'zod';
import { moneyInput } from '@/domain/finance/model';
import { isCalendarDate } from '@/domain/finance/calendar';
import { minor, fromMinor } from '@/domain/finance/money';

const uuid = z.uuid().toLowerCase();
const scope = { companyId: uuid, registrationId: uuid, jurisdiction: z.enum(['PMR', 'MOLDOVA']) };
const date = z.string().refine((value) => isCalendarDate(value) && !value.startsWith('0000'));
const amount = moneyInput
  .refine((value) => moneyInput.safeParse(value).success && minor(value) > 0n)
  .transform((value) => fromMinor(minor(value)));
const write = { ...scope, key: uuid };
const target = { id: uuid, expectedVersion: z.int().positive().max(2147483646) };

export const entryData = z.strictObject({
  type: z.enum(['income', 'expense']),
  accountId: uuid,
  date,
  amount,
  description: z.string().trim().min(1).max(200),
  comment: z.string().trim().max(2000).default(''),
  categoryId: uuid.optional(),
  counterpartyId: uuid.optional(),
  status: z.enum(['posted', 'pending']),
  // Set when the entry settles an invoice (or part of it).
  invoiceId: uuid.optional(),
});
export const transferData = z
  .strictObject({
    fromAccountId: uuid,
    toAccountId: uuid,
    date,
    amount,
    description: z.string().trim().min(1).max(200),
    comment: z.string().trim().max(2000).default(''),
  })
  .refine((value) => value.fromAccountId !== value.toAccountId);
export type TransferData = z.infer<typeof transferData>;
export type EntryData = z.infer<typeof entryData>;

export const journalCommand = z.discriminatedUnion('action', [
  z.strictObject({ ...write, action: z.literal('create'), data: entryData }),
  z.strictObject({ ...write, action: z.literal('transfer'), data: transferData }),
  z.strictObject({ ...write, ...target, action: z.literal('confirm') }),
  z.strictObject({ ...write, ...target, action: z.literal('cancel') }),
  z.strictObject({
    ...write,
    ...target,
    action: z.literal('reverse'),
    data: z.strictObject({ date, reason: z.string().trim().min(1).max(200) }),
  }),
]);
export type JournalCommand = z.infer<typeof journalCommand>;

export const journalQuery = z.discriminatedUnion('view', [
  z.strictObject({ ...scope, view: z.literal('overview') }),
  z.strictObject({ ...scope, view: z.literal('lookups') }),
  z.strictObject({ ...scope, view: z.literal('entry'), id: uuid }),
  z.strictObject({
    ...scope,
    view: z.literal('journal'),
    limit: z
      .string()
      .regex(/^[1-9]\d{0,2}$/)
      .transform(Number)
      .pipe(z.int().max(100))
      .default(50),
    cursor: z.string().max(512).optional(),
  }),
]);
export type JournalQuery = z.infer<typeof journalQuery>;

export type EntryStatus = 'draft' | 'pending' | 'posted' | 'cancelled';
export type Entry = {
  id: string;
  version: number;
  number: string;
  type: 'income' | 'expense' | 'transfer';
  direction: 'income' | 'expense';
  status: EntryStatus;
  date: string;
  amount: string;
  currency: 'PRB' | 'MDL';
  description: string;
  comment: string;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string | null;
  counterpartyId: string | null;
  counterpartyName: string | null;
  isReversal: boolean;
  reversed: boolean;
};
export type AccountBalance = {
  id: string;
  name: string;
  type: string;
  version: number;
  archived: boolean;
  bank: string;
  maskedNumber: string;
  openingDate: string;
  openingAmount: string;
  balance: string;
};
export type Flow = { income: string; expenses: string };
export type Overview = {
  today: string;
  currency: 'PRB' | 'MDL';
  accounts: AccountBalance[];
  total: string;
  month: Flow;
  previous: Flow;
  unconfirmed: number;
};
export type Lookups = {
  categories: { id: string; name: string; direction: 'income' | 'expense'; archived: boolean }[];
  counterparties: { id: string; name: string; role: string; archived: boolean }[];
};
export type JournalPage = { items: Entry[]; nextCursor: string | null };
export type JournalResult = { id: string; version: number; correlationId: string };
