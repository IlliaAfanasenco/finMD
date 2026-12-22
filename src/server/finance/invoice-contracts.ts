import { z } from 'zod';
import { moneyInput } from '@/domain/finance/model';
import { isCalendarDate } from '@/domain/finance/calendar';
import { minor, fromMinor } from '@/domain/finance/money';

const uuid = z.uuid().toLowerCase();
const scope = { companyId: uuid, registrationId: uuid, jurisdiction: z.enum(['PMR', 'MOLDOVA']) };
const date = z.string().refine((value) => isCalendarDate(value) && !value.startsWith('0000'));
const amount = moneyInput
  .refine((value) => minor(value) > 0n)
  .transform((value) => fromMinor(minor(value)));
const direction = z.enum(['outgoing', 'incoming']);
const write = { ...scope, key: uuid };

export const invoiceData = z
  .strictObject({
    direction,
    counterpartyId: uuid,
    // An outgoing number is assigned by the server when it is left empty.
    number: z.string().trim().max(60).default(''),
    issueDate: date,
    dueDate: date,
    amount,
    description: z.string().trim().min(1).max(200),
  })
  .refine((value) => value.dueDate >= value.issueDate)
  .refine((value) => value.direction === 'outgoing' || value.number !== '');
export type InvoiceData = z.infer<typeof invoiceData>;

export const invoiceCommand = z.discriminatedUnion('action', [
  z.strictObject({ ...write, action: z.literal('create'), data: invoiceData }),
  z.strictObject({
    ...write,
    action: z.literal('cancel'),
    id: uuid,
    expectedVersion: z.int().positive().max(2147483646),
  }),
]);
export type InvoiceCommand = z.infer<typeof invoiceCommand>;

export const invoiceQuery = z.discriminatedUnion('view', [
  z.strictObject({ ...scope, view: z.literal('list'), direction: direction.optional() }),
  z.strictObject({ ...scope, view: z.literal('invoice'), id: uuid }),
]);
export type InvoiceQuery = z.infer<typeof invoiceQuery>;

export type InvoiceState = 'open' | 'partial' | 'paid' | 'overdue' | 'cancelled';
export type Invoice = {
  id: string;
  version: number;
  direction: 'outgoing' | 'incoming';
  number: string;
  counterpartyId: string;
  counterpartyName: string;
  issueDate: string;
  dueDate: string;
  amount: string;
  paid: string;
  remaining: string;
  currency: 'PRB' | 'MDL';
  description: string;
  status: 'open' | 'cancelled';
  state: InvoiceState;
};
export type InvoiceList = { items: Invoice[]; today: string };
export type InvoiceResult = { id: string; version: number; correlationId: string };
