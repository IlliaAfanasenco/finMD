'use client';

import { CalendarDays, Download, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DateRangePicker } from '@/components/forms/DateRangePicker';
import { currencies, type Currency } from '@/domain/finance/model';
import { PeriodSelector } from '@/components/financial/PeriodSelector';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Headers';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { useUserPreferences } from '@/features/user-profile/user-preferences';
import { useFinance } from '@/features/finance/use-finance';
import { financialCsv, downloadFinancialCsv } from '../services/dashboard-csv';
import { periodOptions, type PeriodSelection } from '../services/periods';
import type { DashboardSnapshot } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';

export function DashboardHeader({
  company,
  today,
  selection,
  currency,
  onCurrencyChange,
  onChange,
  snapshot,
}: {
  company: string;
  today: string;
  selection: PeriodSelection;
  currency: Currency;
  onCurrencyChange: (currency: Currency) => void;
  onChange: (selection: PeriodSelection) => void;
  snapshot?: DashboardSnapshot;
}) {
  const t = useTranslations('Dashboard');
  const finance = useTranslations('Finance');
  const { displayName } = useUserPreferences();
  const { date } = useFinanceFormat();
  const range = snapshot?.period.current;
  const session = useFinance();
  function exportFile() {
    const scope = session.target();
    if (
      !snapshot ||
      !session.authorize('finance.read', scope, 'finance.export') ||
      !session.authorize('finance.export', scope, 'finance.export')
    )
      return;
    const headings = [
      t('csv.company'),
      t('csv.companyId'),
      t('csv.jurisdiction'),
      t('csv.currency'),
      t('dates.start'),
      t('dates.end'),
      t('csv.metric'),
      t('csv.amount'),
      t('csv.note'),
    ];
    downloadFinancialCsv(
      financialCsv(snapshot, company, (key) => t(`metrics.${key}`), headings, t('csv.disclaimer')),
      snapshot,
    );
  }

  return (
    <div className="grid gap-4">
      <PageHeader
        title={t('greeting', { name: displayName })}
        description={t('headerContext', { company, date: date(today) })}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="px-3 sm:px-4"
              hidden={!session.canCompany('finance.read') || !session.canCompany('finance.export')}
              onClick={exportFile}
              disabled={!snapshot}
            >
              <Download aria-hidden="true" />
              {t('export')}
            </Button>
            <QuickActions
              includeReport
              trigger={
                <Button className="px-3 sm:px-4">
                  <Plus aria-hidden="true" />
                  {t('quickAdd')}
                </Button>
              }
            />
          </div>
        }
      />
      <div className="grid min-w-0 gap-3 rounded-lg border border-border bg-card px-3 py-2 sm:grid-cols-[minmax(11rem,auto)_minmax(6rem,auto)_1fr] sm:items-end sm:px-4">
        <PeriodSelector
          label={t('period')}
          value={selection.option}
          options={periodOptions.map((value) => ({ value, label: t(`periods.${value}`) }))}
          onValueChange={(option) =>
            onChange({
              option,
              custom: selection.custom ?? {
                start: range?.start ?? today,
                end: range?.end ?? today,
              },
            })
          }
        />
        <PeriodSelector
          label={finance('currency')}
          value={currency}
          options={currencies.map((value) => ({ value, label: value }))}
          onValueChange={onCurrencyChange}
        />
        {range && (
          <p className="flex min-h-8 items-center gap-2 text-sm sm:min-h-10 text-muted-foreground">
            <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
            <span>{t('dateSpan', { start: date(range.start), end: date(range.end) })}</span>
          </p>
        )}
        {selection.option === 'custom' && (
          <div className="sm:col-span-3">
            <DateRangePicker
              label={t('periods.custom')}
              startLabel={t('dates.start')}
              endLabel={t('dates.end')}
              value={selection.custom ?? { start: today, end: today }}
              onValueChange={(custom) => onChange({ option: 'custom', custom })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
