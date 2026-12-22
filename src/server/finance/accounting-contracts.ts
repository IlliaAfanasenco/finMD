import { z } from 'zod';
import { isCalendarDate } from '@/domain/finance/calendar';
import { fromMinor, minor } from '@/domain/finance/money';
import { moneyInput } from '@/domain/finance/model';

const uuid = z.uuid().toLowerCase();
const scope = { companyId: uuid, registrationId: uuid, jurisdiction: z.enum(['PMR', 'MOLDOVA']) };
const date = z.string().refine((value) => isCalendarDate(value) && !value.startsWith('0000'));
const amount = moneyInput
  .refine((value) => minor(value) > 0n)
  .transform((value) => fromMinor(minor(value)));
const version = z.int().positive().max(2147483646);
const write = { ...scope, key: uuid };

export const accountTypes = ['asset', 'liability', 'equity', 'revenue', 'expense'] as const;
export const accountData = z.strictObject({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(120),
  type: z.enum(accountTypes),
  parentId: uuid.optional(),
  posting: z.boolean(),
});
export const lineData = z.strictObject({
  accountId: uuid,
  side: z.enum(['debit', 'credit']),
  amount,
});
export const entryData = z.strictObject({
  operationDate: date,
  memo: z.string().trim().min(1).max(200),
  lines: z.array(lineData).min(2).max(100),
});
export const periodData = z
  .strictObject({ start: date, end: date })
  .refine((value) => value.start <= value.end);

export const accountingCommand = z.discriminatedUnion('action', [
  z.strictObject({ ...write, action: z.literal('account.create'), data: accountData }),
  z.strictObject({
    ...write,
    action: z.literal('account.update'),
    id: uuid,
    data: z.strictObject({ name: z.string().trim().min(1).max(120), active: z.boolean() }),
  }),
  z.strictObject({ ...write, action: z.literal('period.create'), data: periodData }),
  z.strictObject({
    ...write,
    action: z.enum(['period.close', 'period.reopen']),
    id: uuid,
    expectedVersion: version,
  }),
  // The draft is posted at once when `post` is set, otherwise it waits for entry.post.
  z.strictObject({
    ...write,
    action: z.literal('entry.create'),
    post: z.boolean().default(false),
    data: entryData,
  }),
  z.strictObject({
    ...write,
    action: z.enum(['entry.post', 'entry.discard']),
    id: uuid,
    expectedVersion: version,
  }),
  z.strictObject({
    ...write,
    action: z.literal('entry.reverse'),
    id: uuid,
    expectedVersion: version,
    data: z.strictObject({ operationDate: date, memo: z.string().trim().min(1).max(200) }),
  }),
]);
export type AccountingCommand = z.infer<typeof accountingCommand>;

export const accountingQuery = z.discriminatedUnion('view', [
  z.strictObject({ ...scope, view: z.literal('accounts') }),
  z.strictObject({ ...scope, view: z.literal('periods') }),
  z.strictObject({ ...scope, view: z.literal('entries'), periodId: uuid.optional() }),
  z.strictObject({ ...scope, view: z.literal('entry'), id: uuid }),
  z.strictObject({ ...scope, view: z.literal('trial-balance'), periodId: uuid }),
  z.strictObject({ ...scope, view: z.literal('ledger'), periodId: uuid, accountId: uuid }),
]);
export type AccountingQuery = z.infer<typeof accountingQuery>;

export type AccountType = (typeof accountTypes)[number];
export type Account = {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  parentId: string | null;
  posting: boolean;
  active: boolean;
};
export type Period = {
  id: string;
  start: string;
  end: string;
  status: 'open' | 'closed';
  version: number;
};
export type EntryLine = { accountId: string; side: 'debit' | 'credit'; amount: string };
export type Entry = {
  id: string;
  periodId: string;
  operationDate: string;
  memo: string;
  status: 'draft' | 'posted' | 'void';
  kind: 'manual' | 'reversal';
  reversalOf: string | null;
  version: number;
  lines: EntryLine[];
};
export type TrialRow = {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  debit: string;
  credit: string;
};
export type TrialBalance = {
  period: Period;
  rows: TrialRow[];
  totalDebit: string;
  totalCredit: string;
};
export type LedgerRow = {
  entryId: string;
  operationDate: string;
  memo: string;
  side: 'debit' | 'credit';
  amount: string;
  balance: string;
};
export type Ledger = {
  account: Account;
  period: Period;
  opening: string;
  rows: LedgerRow[];
  balance: string;
};
export type AccountingResult = { id: string; version: number; correlationId: string };
