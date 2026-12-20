import { cashAt, turnover } from '@/domain/finance/calculations';
import { daysBetween } from '@/domain/finance/calendar';
import type { Currency } from '@/domain/finance/model';
import { minor } from '@/domain/finance/money';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { getPeriod } from '@/features/dashboard/services/periods';
import { summarizeWorkspace } from '@/features/dashboard/services/workspace-overview';
import { scopeFinance, type FinanceWorkspace } from '@/features/finance/finance-data';
import { localOperations } from '@/features/lite-operations/lite-operations';
import type { WorkspaceRecord } from '@/features/workspace-records/record.service';

export const litePeriods = ['month', 'previousMonth'] as const;
export type LitePeriod = (typeof litePeriods)[number];
type OpenInvoice = {
  id: string;
  number: string;
  party?: string;
  due: string;
  overdueDays: number;
  amount: bigint;
};

// Presentation projection over the shared calculations for exactly one registration and currency.
export function getLiteHome(
  workspace: FinanceWorkspace,
  records: readonly WorkspaceRecord[],
  today: string,
  registrationId: string,
  option: LitePeriod,
) {
  const { state, company } = workspace;
  const registration = state.registrations.find(({ id }) => id === registrationId);
  const period = getPeriod({ option }, today);
  if (!registration || !period) throw new Error('Registration and period are required');
  const currency: Currency = currencyByJurisdiction[registration.jurisdiction];
  const financial = scopeFinance(workspace, { currency, registrationId });
  const operations = financial.operations.filter(({ date }) => date <= today);
  const balance = cashAt(financial.accounts, financial.balanceRows, today);
  const open = financial.invoices(today);

  const parties = new Map(state.parties.map(({ id, name }) => [id, name]));
  const partyByInvoice = new Map(state.invoices.map(({ id, partyId }) => [id, partyId]));
  function bills(direction: 'incoming' | 'outgoing') {
    const items = open
      .flatMap<OpenInvoice>(({ id, title, due, date, amount, invoiceDirection }) => {
        if (invoiceDirection !== direction || !amount) return [];
        const dueDate = due ?? date;
        const party = parties.get(partyByInvoice.get(id) ?? '');
        return [
          {
            id,
            number: title,
            // Demo bills without a counterparty can fall back to the company itself.
            party: party === company.name ? undefined : party,
            due: dueDate,
            overdueDays: Math.max(0, daysBetween(dueDate, today)),
            amount: minor(amount),
          },
        ];
      })
      .sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
    return { items, total: items.reduce((sum, item) => sum + item.amount, 0n) };
  }

  // Records without a registration belong to the company's primary one, as in scopeFinance.
  const primaryId = company.id + '-' + company.jurisdiction;
  const scoped = records.filter(
    (row) =>
      row.companyId === company.id &&
      (row.kind === 'task' || (row.registrationId ?? primaryId) === registrationId),
  );
  const { attention } = summarizeWorkspace(
    scoped,
    new Map(operations.map((row) => [row.id, row])),
    open,
    { accounts: [], reports: [] },
    today,
    financial.operationsByDocument,
  );
  const unconfirmed = operations.filter(
    ({ status }) => status === 'pending' || status === 'draft',
  ).length;

  return {
    currency,
    period,
    hasAccount: financial.accounts.some(({ key }) => key !== 'unassigned'),
    cash: balance.cash,
    accounts: balance.accounts.map((row) => ({ ...row, name: financial.accountNames[row.key] })),
    flow: turnover(operations, period.current.start, period.current.end),
    previous: turnover(operations, period.previous.start, period.previous.end),
    toPay: bills('outgoing'),
    toReceive: bills('incoming'),
    todo: [
      ...(unconfirmed
        ? [{ key: 'unconfirmed' as const, count: unconfirmed, href: '/transactions' }]
        : []),
      ...attention.flatMap(({ key, count, href }) =>
        key === 'incompleteDocuments' || key === 'newDocuments' || key === 'overdueTasks'
          ? [{ key, count, href }]
          : [],
      ),
    ],
    recent: localOperations({ ...financial, operations }, state.audit)
      .filter(({ row }) => row.status !== 'cancelled')
      .slice(0, 5),
  };
}
export type LiteHome = ReturnType<typeof getLiteHome>;
