import { expect, it } from 'vitest';
import { applyAccounting, type AccountingCommand } from '@/domain/accounting/service';
import { emptyAccounting } from '@/domain/accounting/model';
import { buildRegisters } from '@/domain/accounting/registers';
import { invoiceBalance } from '@/domain/finance/calculations';
import { emptyFinance } from '@/domain/finance/model';
import { mapTrialBalance } from '@/domain/reporting/demo-template';
import { demoExport, demoWatermark } from '@/domain/reporting/export';
import {
  emptyReporting,
  latestEvent,
  scopedReports,
  updateReporting,
} from '@/domain/reporting/service';
import { listCompanies } from '@/features/companies/company.service';
import { DocumentService, projectDocuments } from '@/features/documents/document-service';
import { emptyMetadata, type BusinessDocument } from '@/features/documents/model';
import { getFinanceWorkspace } from '@/features/finance/finance-data';
import { changeFinance } from '@/features/finance/finance-service';

const date = '2026-01-10';

it.each([
  { jurisdiction: 'pmr', currency: 'PRB', prefix: 'DEMO-P' },
  { jurisdiction: 'moldova', currency: 'MDL', prefix: 'DEMO-M' },
] as const)(
  'carries an exact payment through review, reconciliation and a closed demo report in $jurisdiction',
  async ({ jurisdiction, currency, prefix }) => {
    const company = { ...listCompanies([])[0], id: 'phase10-synthetic', jurisdiction };
    const scope = {
      companyId: company.id,
      registrationId: company.id + '-' + jurisdiction,
      jurisdiction,
      currency,
    };
    const registration = { ...scope, id: scope.registrationId, name: 'Synthetic registration' };
    const at = date + 'T12:00:00Z';
    let sequence = 0;
    const context = { actor: 'Synthetic tester', at, today: date, id: () => 'event-' + ++sequence };
    let doc: BusinessDocument = {
      ...scope,
      id: 'evidence',
      metadata: { ...emptyMetadata, title: 'Synthetic receipt', date },
      uploadedAt: at,
      status: 'new',
      processing: 'manual',
      archived: false,
      favorite: false,
      versions: [],
      activity: [],
    };
    const service = new DocumentService({
      list: async () => [doc],
      read: async () => undefined,
      async commit(change) {
        doc = change([doc]);
        return doc;
      },
    });
    const account = {
      ...scope,
      id: 'bank',
      name: 'Synthetic account',
      type: 'bank',
      bank: '',
      maskedNumber: '',
      openingAmount: '0.00',
      openingDate: '2026-01-01',
      note: '',
      archived: false,
    };
    const party = {
      ...scope,
      id: 'customer',
      name: 'Synthetic customer',
      role: 'customer',
      type: 'organization',
      taxId: '',
      registration: '',
      address: '',
      email: '',
      phone: '',
      contact: '',
      bankDetails: '',
      note: '',
      archived: false,
      documentIds: [],
    };
    const invoice = {
      ...scope,
      id: 'invoice',
      number: 'SYN-001',
      date,
      due: '2026-01-31',
      state: 'issued',
      direction: 'outgoing',
      partyId: party.id,
      items: [{ description: 'Synthetic sale', quantity: '1', price: '0.31' }],
      documentIds: [],
      note: '',
    } as const;
    const payment = {
      ...scope,
      id: 'payment',
      number: 'SYN-P-001',
      description: 'Synthetic payment',
      date,
      accountId: account.id,
      partyId: party.id,
      status: 'posted',
      amount: '0.30',
      type: 'income',
      direction: 'income',
      comment: '',
      purpose: '',
      documentIds: [],
    };
    let finance = emptyFinance;
    const change = (command: Parameters<typeof changeFinance>[2]) => {
      const workspace = getFinanceWorkspace(company, projectDocuments([doc], []), finance);
      finance = changeFinance(finance, workspace, command, context);
    };
    change({ entity: 'accounts', value: account });
    change({ entity: 'parties', value: party });
    change({ entity: 'invoices', value: invoice });
    change({ entity: 'transactions', value: payment, invoiceId: invoice.id });
    expect(invoiceBalance(finance.invoices[0], finance, date).remaining).toBe(1n);
    await service.update(
      scope,
      doc,
      { action: 'confirm', metadata: doc.metadata, partyIds: [] },
      context.actor,
    );
    expect(doc.status).toBe('processed');
    change({ entity: 'transactions', value: payment, documentLink: { id: doc.id, attach: true } });

    let accounting = emptyAccounting;
    const sources = {
      registrations: [registration],
      transactions: finance.transactions,
      invoices: finance.invoices,
      payments: finance.payments,
      documents: [
        {
          ...scope,
          id: doc.id,
          title: doc.metadata.title,
          date,
          archived: false,
          status: doc.status,
        },
      ],
    };
    const post = (command: AccountingCommand) => {
      accounting = applyAccounting(accounting, command, { ...context, scope, sources });
    };
    post({ type: 'createPeriod', start: '2026-01-01', end: '2026-01-31' });
    const periodId = accounting.periods[0].id;
    post({
      type: 'saveEntry',
      periodId,
      values: {
        operationDate: date,
        postingDate: date,
        memo: 'Synthetic payment',
        kind: 'primary',
        transactionId: payment.id,
        documentIds: [doc.id],
        lines: [
          { accountId: prefix + '-A-CASH', side: 'debit', amount: payment.amount },
          { accountId: prefix + '-R', side: 'credit', amount: payment.amount },
        ],
      },
    });
    const id = accounting.entries[0].id;
    post({ type: 'checkEntry', id, periodId });
    post({ type: 'postEntry', id, periodId });
    const registers = buildRegisters(accounting, accounting.periods[0]);
    expect(registers.registers.find((row) => row.account.name === 'cash')?.closing).toBe(30n);
    expect(registers.total).toMatchObject({ debit: 30n, credit: 30n });
    post({
      type: 'reconcile',
      periodId,
      values: {
        transactionId: payment.id,
        entryId: id,
        documentId: doc.id,
        invoiceId: invoice.id,
        status: 'matched',
        bankReference: '',
        note: 'Synthetic evidence',
      },
    });
    post({ type: 'periodStatus', periodId, status: 'review' });
    post({
      type: 'checklist',
      periodId,
      checks: { balancesReviewed: true, questionsReviewed: true },
    });
    post({ type: 'periodStatus', periodId, status: 'ready' });
    post({ type: 'periodStatus', periodId, status: 'closed' });
    expect(() => post({ type: 'voidEntry', periodId, id })).toThrow('locked');

    const period = accounting.periods[0];
    const mapped = mapTrialBalance(accounting, period);
    const env = { ...context, scope, period, accountingState: accounting };
    let reporting = updateReporting(emptyReporting, env, {
      type: 'save',
      values: { ...mapped.values, explanation: 'Synthetic report' },
      reason: 'Audit test',
      refreshSources: true,
    });
    expect(demoExport(reporting.reports[0], 'csv')).toBeUndefined();
    for (const type of ['validate', 'review', 'approve', 'export'] as const) {
      const report = reporting.reports[0];
      const target = { id: report.id, expected: latestEvent(report).id };
      reporting = updateReporting(
        reporting,
        env,
        type === 'export' ? { type, ...target, format: 'json' } : { type, ...target },
      );
    }
    expect(latestEvent(reporting.reports[0]).status).toBe('exported');
    for (const format of ['csv', 'json'] as const)
      expect(demoExport(reporting.reports[0], format)?.contents).toContain(demoWatermark);
    expect(reporting.reports[0].events).toHaveLength(5);
    expect(scopedReports(reporting, { ...scope, registrationId: 'distinct-registration' })).toEqual(
      [],
    );
    await service.update(scope, doc, { action: 'archive' }, context.actor);
    expect(doc.activity.at(-1)?.type).toBe('archived');
  },
);
