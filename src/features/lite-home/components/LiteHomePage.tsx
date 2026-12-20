'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ErrorState } from '@/components/feedback/States';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { PageHeader } from '@/components/ui/Headers';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { useFinance } from '@/features/finance/use-finance';
import { getLiteHome, type LitePeriod } from '../lite-home';
import { LiteActions } from './LiteActions';
import { LiteBills } from './LiteBills';
import { LiteMoney } from './LiteMoney';
import { LiteMonth } from './LiteMonth';
import { LiteRecent } from './LiteRecent';
import { LiteTodo } from './LiteTodo';

export function LiteHomePage() {
  const t = useTranslations('LiteHome');
  const dashboard = useTranslations('Dashboard');
  const labels = useFinanceLabels();
  const { date } = useFinanceFormat();
  const { company, workspace, records, today } = useFinance();
  const { registrations } = workspace.state;
  const [selected, setSelected] = useState(workspace.primaryId);
  const [period, setPeriod] = useState<LitePeriod>('month');
  const [attempt, setAttempt] = useState(0);
  const registrationId = registrations.find(({ id }) => id === selected)?.id ?? workspace.primaryId;
  const { home } = useMemo(() => {
    try {
      return { attempt, home: getLiteHome(workspace, records, today, registrationId, period) };
    } catch {
      return { attempt, home: undefined };
    }
  }, [workspace, records, today, registrationId, period, attempt]);

  return (
    <div className="grid min-w-0 gap-4 lg:gap-5">
      <PageHeader
        title={t('title')}
        description={company.name + ' · ' + date(today)}
        actions={<Badge tone="warning">{t('demo')}</Badge>}
      />
      {registrations.length > 1 && (
        <ChoiceBar
          label={t('registration')}
          value={registrationId}
          options={registrations.map((row) => ({
            value: row.id,
            label: labels.registration(row) + ' · ' + currencyByJurisdiction[row.jurisdiction],
          }))}
          onValueChange={setSelected}
        />
      )}
      {!home ? (
        <ErrorState
          title={dashboard('error')}
          action={
            <Button onClick={() => setAttempt((value) => value + 1)}>{dashboard('retry')}</Button>
          }
        />
      ) : (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-5">
          <div className="grid min-w-0 gap-4 lg:gap-5">
            <LiteMoney home={home} />
            <LiteActions registrationId={registrationId} hasAccount={home.hasAccount} />
          </div>
          <div className="grid min-w-0 gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:gap-5">
            <LiteBills kind="toPay" bills={home.toPay} currency={home.currency} />
            <LiteTodo items={home.todo} />
            <LiteBills kind="toReceive" bills={home.toReceive} currency={home.currency} />
          </div>
          <div className="grid min-w-0 gap-4 lg:gap-5">
            <LiteMonth home={home} value={period} onValueChange={setPeriod} />
            <LiteRecent operations={home.recent} currency={home.currency} />
          </div>
        </div>
      )}
    </div>
  );
}
