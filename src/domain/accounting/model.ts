import { z } from 'zod';
import { isCalendarDate } from '@/domain/finance/calendar';
import { currencies, jurisdictions, moneyInput, rateInput } from '@/domain/finance/model';

const id = z.string().min(1);
export const date = z.string().refine(isCalendarDate);
export const scopeSchema = z.object({
  companyId: id,
  registrationId: id,
  jurisdiction: z.enum(jurisdictions),
  currency: z.enum(currencies),
});
export type AccountingScope = z.infer<typeof scopeSchema>;

export const checkItems = ['balancesReviewed', 'questionsReviewed'] as const;
const checksSchema = z.object({ balancesReviewed: z.boolean(), questionsReviewed: z.boolean() });
export type ClosingChecklist = z.infer<typeof checksSchema>;
export const periodStatuses = ['open', 'review', 'ready', 'closed'] as const;
export const periodSchema = scopeSchema.extend({
  id,
  start: date,
  end: date,
  status: z.enum(periodStatuses),
  chartVersion: id,
  checks: checksSchema,
});
export type AccountingPeriod = z.infer<typeof periodSchema>;

export const entryKinds = [
  'manual',
  'primary',
  'supplement',
  'reversal',
  'correction',
  'opening',
  'openingAdjustment',
] as const;
export const entryStatuses = ['draft', 'checked', 'posted', 'void'] as const;
export const lineSchema = z.object({
  accountId: id,
  side: z.enum(['debit', 'credit']),
  amount: moneyInput,
  foreign: z
    .object({
      amount: moneyInput,
      currency: z.enum(currencies),
      rate: rateInput,
      source: z.string().trim().min(1).max(200),
    })
    .optional(),
});
export type JournalEntryLine = z.infer<typeof lineSchema>;
export const entryInput = z.object({
  operationDate: date,
  postingDate: date,
  memo: z.string().trim().min(1).max(200),
  lines: z.array(lineSchema).max(100),
  transactionId: id.optional(),
  documentIds: z.array(id).max(100),
  kind: z.enum(entryKinds),
  relatedId: id.optional(),
});
export const entrySchema = scopeSchema.extend(entryInput.shape).extend({
  id,
  periodId: id,
  chartVersion: id,
  status: z.enum(entryStatuses),
});
export type JournalEntry = z.infer<typeof entrySchema>;
export type EntryInput = z.infer<typeof entryInput>;
export type OpeningBalance = JournalEntry & { kind: 'opening' | 'openingAdjustment' };

export const reconciliationStatuses = [
  'unmatched',
  'possible',
  'partial',
  'matched',
  'difference',
] as const;
export const reconciliationInput = z.object({
  status: z.enum(reconciliationStatuses),
  bankReference: z.string().trim().max(200),
  transactionId: id,
  entryId: id.optional(),
  documentId: id.optional(),
  invoiceId: id.optional(),
  note: z.string().trim().max(2000),
});
const reconciliationSchema = scopeSchema
  .extend(reconciliationInput.shape)
  .extend({ id, periodId: id });
export type Reconciliation = z.infer<typeof reconciliationSchema>;

export const assetStatuses = ['inUse', 'stored', 'disposed'] as const;
export const assetInput = z.object({
  name: z.string().trim().min(1).max(200),
  inventoryNumber: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(100),
  acquiredOn: date,
  amount: moneyInput,
  documentId: id,
  location: z.string().trim().min(1).max(200),
  custodian: z.string().trim().min(1).max(200),
  status: z.enum(assetStatuses),
  disposedOn: date.optional(),
  entryIds: z.array(id).max(100),
});
const assetSchema = scopeSchema.extend(assetInput.shape).extend({
  id,
  periodId: id,
  depreciationRuleVersion: id.optional(),
  depreciationStart: date.optional(),
  usefulLifeMonths: z.number().int().positive().optional(),
  residualValue: moneyInput.optional(),
});
export type FixedAsset = z.infer<typeof assetSchema>;

export const auditActions = [
  'created',
  'edited',
  'checked',
  'posted',
  'voided',
  'review',
  'ready',
  'closed',
  'reopened',
  'checklist',
  'reconciled',
  'assetSaved',
] as const;
const auditSchema = scopeSchema.extend({
  id,
  entityId: id,
  periodId: id,
  at: z.iso.datetime(),
  actor: id,
  action: z.enum(auditActions),
  reason: z.string().optional(),
  before: z.json(),
  after: z.json(),
});
export type AccountingAuditEvent = z.infer<typeof auditSchema>;

export const accountingStateSchema = z.object({
  version: z.literal(1),
  periods: z.array(periodSchema),
  entries: z.array(entrySchema),
  reconciliations: z.array(reconciliationSchema),
  assets: z.array(assetSchema),
  audit: z.array(auditSchema),
});
export type AccountingState = z.infer<typeof accountingStateSchema>;
export const emptyAccounting: AccountingState = {
  version: 1,
  periods: [],
  entries: [],
  reconciliations: [],
  assets: [],
  audit: [],
};

export function sameRegistration(
  row: Omit<AccountingScope, 'currency'>,
  scope: Omit<AccountingScope, 'currency'>,
) {
  return (
    row.companyId === scope.companyId &&
    row.registrationId === scope.registrationId &&
    row.jurisdiction === scope.jurisdiction
  );
}

export function inScope(row: AccountingScope, scope: AccountingScope) {
  return sameRegistration(row, scope) && row.currency === scope.currency;
}

export function inPeriod(rowDate: string, period: Pick<AccountingPeriod, 'start' | 'end'>) {
  return rowDate >= period.start && rowDate <= period.end;
}
