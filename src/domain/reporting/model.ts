import { z } from 'zod';
import { date, scopeSchema } from '@/domain/accounting/model';

const id = z.string().min(1);
export const workflowStatuses = [
  'notStarted',
  'draft',
  'missingData',
  'requiresReview',
  'validationFailed',
  'validated',
  'internallyApproved',
  'exported',
  'archived',
] as const;
export type ReportingStatus = (typeof workflowStatuses)[number];
export type GovernmentReceipt = {
  status: 'submitted' | 'accepted' | 'rejected' | 'correctionRequired';
  jurisdiction: 'pmr' | 'moldova';
  authorityReference: string;
  receivedAt: string;
};

export const reportFieldIds = ['debit', 'credit', 'difference', 'explanation'] as const;
export type ReportFieldId = (typeof reportFieldIds)[number];
export type ReportField = { id: ReportFieldId; type: 'money' | 'text'; required: boolean };
export type ReportSection = { id: 'turnover'; fields: readonly ReportField[] };
export type ReportTemplate = {
  id: 'demo-pmr-turnover' | 'demo-moldova-turnover';
  jurisdiction: 'pmr' | 'moldova';
  kind: 'demo';
};
export type ReportTemplateVersion = {
  template: ReportTemplate;
  version: '1';
  sections: readonly ReportSection[];
};
export type MappingRule = 'postedDebit' | 'postedCredit' | 'difference';
export type ReportFieldMapping = { field: ReportFieldId; rule: MappingRule; version: '1' };

const sourceSchema = z.object({
  kind: z.enum([
    'transaction',
    'account',
    'entry',
    'document',
    'trialBalance',
    'manual',
    'rule',
    'invoice',
    'counterparty',
  ]),
  id,
  label: z.string().optional(),
  amount: z.string().optional(),
  lineIndex: z.number().int().nonnegative().optional(),
  side: z.enum(['debit', 'credit']).optional(),
});
export type SourceReference = z.infer<typeof sourceSchema>;
const traceSchema = z.object({
  rule: z.enum(['postedDebit', 'postedCredit', 'difference']),
  version: z.literal('1'),
  value: z.string(),
  sources: z.array(sourceSchema),
});
export type CalculationTrace = z.infer<typeof traceSchema>;
export const valuesSchema = z.object({
  debit: z.string().max(40),
  credit: z.string().max(40),
  difference: z.string().max(40),
  explanation: z.string().max(2000),
});
export type ReportValues = z.infer<typeof valuesSchema>;
export const tracesSchema = z.partialRecord(z.enum(reportFieldIds), traceSchema);
export type ReportTraces = z.infer<typeof tracesSchema>;

const contextSchema = scopeSchema.extend({
  periodId: id,
  start: date,
  end: date,
  chartVersion: id,
  templateId: z.enum(['demo-pmr-turnover', 'demo-moldova-turnover']),
  templateVersion: z.literal('1'),
});
export type ReportContext = z.infer<typeof contextSchema>;
const snapshotSchema = z.object({
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  actor: id,
  reason: z.string().trim().min(1).max(500),
  values: valuesSchema,
  traces: tracesSchema,
  sourcesAvailable: z.boolean(),
});
export type ReportSnapshot = z.infer<typeof snapshotSchema>;
const eventSchema = z.object({
  id,
  version: z.number().int().positive(),
  status: z.enum(workflowStatuses),
  at: z.iso.datetime(),
  actor: id,
  format: z.enum(['csv', 'json']).optional(),
});
export const draftSchema = z.object({
  id,
  context: contextSchema,
  snapshots: z.tuple([snapshotSchema], snapshotSchema),
  events: z.tuple([eventSchema], eventSchema),
});
export type ReportDraft = z.infer<typeof draftSchema>;
export type ReportingEvent = z.infer<typeof eventSchema>;

export const reminderInput = z.object({
  date,
  title: z.string().trim().min(1).max(160),
  reportId: id.optional(),
});
export const reminderSchema = scopeSchema.extend(reminderInput.shape).extend({ id });
export type ReportingReminder = z.infer<typeof reminderSchema>;
