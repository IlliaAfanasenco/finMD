import { z } from 'zod';
import { isCalendarDate } from './calendar';

export const currencies = ['MDL', 'PRB'] as const;
export const jurisdictions = ['pmr', 'moldova'] as const;
export const directions = ['income', 'expense'] as const;
export const documentTypes = [
  'receipt',
  'deliveryNote',
  'invoice',
  'contract',
  'statement',
  'act',
  'file',
] as const;
export const transactionTypes = [...directions, 'transfer', 'refund', 'adjustment'] as const;
export const transactionStatuses = ['draft', 'pending', 'posted', 'cancelled'] as const;
export const accountTypes = ['bank', 'cash', 'wallet', 'otherAccount'] as const;
export const partyRoles = ['customer', 'supplier', 'both'] as const;
export const partyTypes = ['individual', 'organization'] as const;
export const invoiceDirections = ['outgoing', 'incoming'] as const;
export const moneyInput = z.string().regex(/^[+-]?\d{1,15}(?:\.\d{1,2})?$/);
export const quantityInput = z.string().regex(/^\d{1,9}(?:\.\d{1,6})?$/);
export const rateInput = z.string().regex(/^\d{1,15}(?:\.\d{1,12})?$/);
const id = z.string().min(1);
const name = z.string().trim().min(1).max(200);
const note = z.string().trim().max(2000);
const short = z.string().trim().max(200);
const date = z.string().refine(isCalendarDate);
const currency = z.enum(currencies);
const companyOwned = z.object({ id, companyId: id });
const registered = companyOwned.extend({ registrationId: id, currency });
const maskedNumber = z.string().regex(/^(?:[•*Xx -]*\d{0,4})?$/);
const archived = { archived: z.boolean() };

export const registrationSchema = companyOwned.extend({
  jurisdiction: z.enum(jurisdictions),
  name: short,
});
export const accountSchema = companyOwned.extend({
  registrationId: id.optional(),
  currency,
  name,
  type: z.enum(accountTypes),
  bank: short,
  maskedNumber,
  openingAmount: moneyInput,
  openingDate: date,
  note,
  ...archived,
});
export const partySchema = companyOwned.extend({
  registrationId: id.optional(),
  name,
  role: z.enum(partyRoles),
  type: z.enum(partyTypes),
  jurisdiction: z.enum(jurisdictions),
  registration: short,
  taxId: short,
  address: short,
  email: z.union([z.literal(''), z.email()]),
  phone: short,
  contact: short,
  bankDetails: maskedNumber,
  note,
  documentIds: z.array(id),
  ...archived,
});
export const categorySchema = companyOwned.extend({
  name,
  direction: z.enum(directions),
  ...archived,
});
export const transferSchema = z.object({
  destinationId: id,
  destinationAmount: moneyInput,
  rate: rateInput.optional(),
  source: short.optional(),
});
export const transactionSchema = registered.extend({
  number: name,
  description: name,
  date,
  type: z.enum(transactionTypes),
  direction: z.enum(directions),
  status: z.enum(transactionStatuses),
  amount: moneyInput,
  accountId: id,
  partyId: id.optional(),
  categoryId: id.optional(),
  documentIds: z.array(id),
  comment: note,
  purpose: note,
  transfer: transferSchema.optional(),
});
export const itemSchema = z.object({
  description: name,
  quantity: quantityInput,
  price: moneyInput,
});
export const invoiceSchema = registered.extend({
  number: name,
  date,
  due: date,
  direction: z.enum(invoiceDirections),
  state: z.enum(['draft', 'issued', 'cancelled']),
  partyId: id,
  items: z.array(itemSchema).min(1).max(100),
  note,
  documentIds: z.array(id),
});
export const paymentSchema = companyOwned.extend({ invoiceId: id, transactionId: id });
export const auditActions = [
  'created',
  'edited',
  'confirmed',
  'queued',
  'cancelled',
  'categoryChanged',
  'documentLinked',
  'paymentLinked',
  'archived',
] as const;
const auditSchema = companyOwned.extend({
  actor: id,
  entityId: id,
  action: z.enum(auditActions),
  at: z.iso.datetime(),
  before: z.json(),
  after: z.json(),
});
export const financeStateSchema = z.object({
  version: z.literal(1),
  resetLegacyCompanies: z.array(id),
  registrations: z.array(registrationSchema),
  accounts: z.array(accountSchema),
  parties: z.array(partySchema),
  categories: z.array(categorySchema),
  transactions: z.array(transactionSchema),
  invoices: z.array(invoiceSchema),
  payments: z.array(paymentSchema),
  audit: z.array(auditSchema),
});
export type FinanceState = z.infer<typeof financeStateSchema>;
export type CompanyRegistration = z.infer<typeof registrationSchema>;
export type FinancialAccount = z.infer<typeof accountSchema>;
export type Counterparty = z.infer<typeof partySchema>;
export type TransactionCategory = z.infer<typeof categorySchema>;
export type FinancialTransaction = z.infer<typeof transactionSchema>;
export type InternalTransfer = z.infer<typeof transferSchema>;
export type Invoice = z.infer<typeof invoiceSchema>;
export type InvoiceItem = z.infer<typeof itemSchema>;
export type Payment = z.infer<typeof paymentSchema>;
export type AuditEvent = z.infer<typeof auditSchema>;
export type Currency = z.infer<typeof currency>;
export type DocumentReference = {
  ownerId?: string;
  id: string;
  companyId: string;
  title: string;
  type: (typeof documentTypes)[number];
  originOperationId?: string;
  registrationId?: string;
  archived?: boolean;
};
export type AccountingPeriod = { start: string; end: string };

export const emptyFinance: FinanceState = {
  version: 1,
  resetLegacyCompanies: [],
  registrations: [],
  accounts: [],
  parties: [],
  categories: [],
  transactions: [],
  invoices: [],
  payments: [],
  audit: [],
};

export function comparablePartyField(value: string) {
  return value.trim().normalize('NFKC').toLowerCase();
}
