'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  BookOpen,
  Boxes,
  CalendarDays,
  ClipboardCheck,
  FileSpreadsheet,
  Files,
  Landmark,
  LayoutDashboard,
  ListChecks,
  ListOrdered,
  Scale,
  TrendingUp,
} from 'lucide-react';
import { Select } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { refreshDocuments } from '@/features/documents/document-store';
import { Link, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { accountingHref, accountingSections, type AccountingSection } from '../navigation';
import { selectAccountingContext, useAccounting, useAccountingMode } from '../use-accounting';
import { AccountingDashboard } from './AccountingDashboard';
import { AccountingPeriodsPage, PeriodClosingPage } from './AccountingPeriodsPage';
import { ChartOfAccountsPage } from './ChartOfAccountsPage';
import { FinancialStatementsPage } from './FinancialStatementsPage';
import { FixedAssetsPage } from './FixedAssetsPage';
import { GeneralLedgerPage } from './GeneralLedgerPage';
import { JournalEntriesPage } from './JournalEntriesPage';
import { ReconciliationPage } from './ReconciliationPage';
import { TrialBalancePage } from './TrialBalancePage';
import { AccountingLink, Field } from './common';

const icons = {
  overview: LayoutDashboard,
  chart: ListOrdered,
  journal: Files,
  ledger: BookOpen,
  'trial-balance': FileSpreadsheet,
  periods: CalendarDays,
  'opening-balances': Landmark,
  reconciliation: ListChecks,
  assets: Boxes,
  'balance-sheet': Scale,
  'profit-and-loss': TrendingUp,
  closing: ClipboardCheck,
};

export function AccountingWorkspace({ section }: { section: AccountingSection }) {
  const t = useTranslations('Accounting');
  const params = useSearchParams();
  const router = useRouter();
  const session = useAccounting(
    params.get('registration') ?? undefined,
    params.get('period') ?? undefined,
  );
  const [mode, setMode] = useAccountingMode();
  const { scope, period, periods, finance } = session;
  const registration = scope?.registrationId ?? '';
  const query = { registration, ...(period ? { period: period.id } : {}) };
  const docStatus = finance.documentStatus;
  const needsDocuments =
    section === 'closing' ||
    section === 'journal' ||
    section === 'opening-balances' ||
    section === 'reconciliation' ||
    section === 'assets';
  const record = params.get('record') ?? undefined;
  const account = params.get('account') ?? undefined;
  const sectionName = t(`sections.${section}`);
  const sections =
    mode === 'accountant'
      ? accountingSections
      : accountingSections.filter((name) => name === 'overview' || name === section);
  const contentKey = [
    section,
    registration,
    section === 'periods' ? '' : period?.id,
    record,
    account,
  ].join(':');

  function renderContent() {
    if (!finance.ready)
      return (
        <p role="status" className="text-sm text-muted-foreground">
          {t('loading')}
        </p>
      );
    if (!scope) return <p role="alert">{t('errors.scope')}</p>;
    if (section === 'overview') return <AccountingDashboard session={session} />;
    if (section === 'chart')
      return <ChartOfAccountsPage scope={scope} period={period} today={finance.today} />;
    if (section === 'periods') return <AccountingPeriodsPage session={session} />;
    if (!period)
      return (
        <Card className="grid gap-2">
          <p>{t('noPeriod')}</p>
          <AccountingLink to="periods" query={{ registration }}>
            {t('createPeriod')}
          </AccountingLink>
        </Card>
      );
    if (needsDocuments && docStatus !== 'ready')
      return (
        <Card className="grid justify-items-start gap-2">
          <p role={docStatus === 'error' ? 'alert' : 'status'}>
            {t(docStatus === 'error' ? 'documentUnavailable' : 'loading')}
          </p>
          {docStatus === 'error' && (
            <Button variant="outline" onClick={() => void refreshDocuments()}>
              {t('retry')}
            </Button>
          )}
        </Card>
      );
    switch (section) {
      case 'journal':
      case 'opening-balances':
        return (
          <JournalEntriesPage
            session={session}
            period={period}
            record={record}
            opening={section === 'opening-balances'}
          />
        );
      case 'ledger':
        return <GeneralLedgerPage session={session} period={period} account={account} />;
      case 'trial-balance':
        return <TrialBalancePage state={session.state} period={period} />;
      case 'reconciliation':
        return <ReconciliationPage session={session} period={period} />;
      case 'assets':
        return <FixedAssetsPage session={session} period={period} />;
      case 'balance-sheet':
      case 'profit-and-loss':
        return (
          <FinancialStatementsPage
            state={session.state}
            period={period}
            profit={section === 'profit-and-loss'}
          />
        );
      case 'closing':
        return <PeriodClosingPage session={session} period={period} />;
    }
  }

  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader title={sectionName} description={t('trainingWorkspace')} />
      <Card className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 content-center break-words">
          <p className="text-sm text-muted-foreground">{t('company')}</p>
          <p className="font-semibold">{finance.company.name}</p>
        </div>
        <Field label={t('registration')}>
          <Select
            value={registration}
            disabled={!finance.ready}
            onChange={(e) => {
              selectAccountingContext(finance.company.id, e.target.value);
              router.push(accountingHref(section, { registration: e.target.value }));
            }}
          >
            {session.sources.registrations.map((row) => (
              <option key={row.id} value={row.id}>
                {row.jurisdiction.toUpperCase()}
                {row.name ? ' · ' + row.name : ''}
              </option>
            ))}
          </Select>
        </Field>
        <div className="relative min-w-0">
          <Field label={t('period')}>
            <Select
              value={period?.id ?? ''}
              disabled={!finance.ready || !periods.length}
              onChange={(e) => {
                selectAccountingContext(finance.company.id, registration, e.target.value);
                router.push(accountingHref(section, { registration, period: e.target.value }));
              }}
            >
              {!periods.length && <option value="">{t('select')}</option>}
              {periods.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.start === row.end ? row.start : row.start + ' → ' + row.end}
                </option>
              ))}
            </Select>
          </Field>
          {period && (
            <span className="pointer-events-none absolute right-0 top-0 text-right text-xs leading-5 text-muted-foreground">
              {t(`periodStatuses.${period.status}`)}
            </span>
          )}
        </div>
        <Field label={t('workspaceMode')}>
          <Select
            value={mode}
            disabled={!finance.ready}
            onChange={(e) => {
              const next = e.target.value === 'entrepreneur' ? 'entrepreneur' : 'accountant';
              setMode(next);
              if (next === 'entrepreneur') router.push(accountingHref('overview', query));
            }}
          >
            <option value="accountant">{t('accountant')}</option>
            <option value="entrepreneur">{t('entrepreneur')}</option>
          </Select>
        </Field>
      </Card>
      <div className="md:hidden">
        <Field label={t('sectionNavigation')}>
          <Select
            value={section}
            disabled={!finance.ready}
            onChange={(event) => {
              const selected = sections.find((name) => name === event.target.value);
              if (selected) router.push(accountingHref(selected, query));
            }}
          >
            {sections.map((name) => (
              <option key={name} value={name}>
                {t(`sections.${name}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <nav
        aria-label={t('sections.overview')}
        className="hidden flex-wrap gap-1.5 rounded-lg border border-border bg-card p-2 md:flex"
      >
        {sections.map((name) => {
          const Icon = icons[name];
          return (
            <Link
              key={name}
              href={accountingHref(name, query)}
              aria-current={section === name ? 'page' : undefined}
              className={cn(
                'flex min-h-10 items-center gap-2 rounded-md px-2.5 py-1 text-sm font-medium',
                section === name
                  ? 'bg-secondary text-secondary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {t(`sections.${name}`)}
            </Link>
          );
        })}
      </nav>
      <div key={contentKey} className="min-w-0">
        {renderContent()}
      </div>
    </div>
  );
}
