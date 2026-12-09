import type { Company, CompanyCurrency } from '@/features/companies/company.service';
import type {
  Account,
  AccountKey,
  DocumentStatus,
  DocumentType,
  Operation,
} from '@/domain/finance/ledger';
import type { ReportingPeriod } from '../services/periods';

export const metricKeys = ['income', 'expenses', 'net', 'cash', 'receivable', 'payable'] as const;
export type MetricKey = (typeof metricKeys)[number];
export const seriesKeys = ['income', 'expenses', 'net', 'cash'] as const;
export type SeriesKey = (typeof seriesKeys)[number];
export type ChartPoint = { date: string; end: string } & Record<SeriesKey, bigint>;
export type CashFlow = {
  opening: bigint;
  transferMovement: bigint;
  income: bigint;
  expenses: bigint;
  net: bigint;
  cash: bigint;
  accounts: { key: AccountKey; balance: bigint; name?: string }[];
};
export type DocumentItem = {
  uploadedAt?: string;
  id: string;
  title: string;
  date: string;
  type: DocumentType;
  status: DocumentStatus;
  operation?: Operation;
};

export type ReportStatus =
  'notStarted' | 'draft' | 'review' | 'ready' | 'sent' | 'accepted' | 'rejected';
export type ReportKey = 'cashReview' | 'documentReview' | 'reconciliation' | 'financeReview';
export type DemoReport = {
  key: ReportKey;
  history: { date: string; status: ReportStatus }[];
};
export type EventType =
  'payInvoice' | 'receivePayment' | 'task' | 'checkDocument' | 'prepareReport';
export type UpcomingItem = {
  id: string;
  date: string;
  type: EventType;
  title?: string;
  report?: ReportKey;
  href: string;
  status: 'planned' | 'pending';
};

export type ActionKey =
  | 'newDocuments'
  | 'incompleteDocuments'
  | 'unpaidInvoices'
  | 'overdueTasks'
  | 'draftReports'
  | 'upcomingObligations';
export type AttentionItem = {
  key: ActionKey;
  href: string;
  count: number;
  priority: 'critical' | 'high' | 'normal' | 'info';
  due?: string;
};

export type DashboardContext = Pick<Company, 'id' | 'jurisdiction'> & {
  currency: CompanyCurrency;
  today: string;
};
export interface DashboardRepository {
  getWorkspace(context: DashboardContext): {
    accounts: readonly Account[];
    reports: DemoReport[];
    reportingDue?: string;
  };
}

export type DashboardSnapshot = {
  context: DashboardContext;
  period: ReportingPeriod;
  metrics: Record<MetricKey, bigint>;
  changes: Partial<Record<MetricKey, number>>;
  cash: CashFlow;
  points: ChartPoint[];
  grouping: 'day' | 'week' | 'month';
  incomeCategories: { key: string; name?: string; amount: bigint }[];
  expenses: { key: string; name?: string; amount: bigint; share: number | undefined }[];
  operations: Operation[];
  documents: DocumentItem[];
  reports: DemoReport[];
  reportingDue?: string;
  events: UpcomingItem[];
  attention: AttentionItem[];
  hasFinancialData: boolean;
};
