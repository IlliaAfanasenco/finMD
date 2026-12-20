'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { FormError } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { PageHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { DetailList } from '@/features/finance/components/FinanceFields';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';
import { getLiteHome } from '@/features/lite-home/lite-home';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';
import { entryAccounts } from '@/features/lite-operations/lite-operations';
import { Link } from '@/i18n/navigation';
import { LiteAccountForm } from './LiteAccountForm';

type Panel = { mode: 'new' } | { mode: 'view' | 'edit'; id: string };

export function LiteAccountsPage({ session }: { session: FinanceSession }) {
  const t = useTranslations('LiteAccounts');
  const finance = useTranslations('Finance');
  const shell = useTranslations('Shell');
  const labels = useFinanceLabels();
  const { money, date } = useFinanceFormat();
  const { workspace, records, company, today, access, target, save } = session;
  const { state } = workspace;
  const [selected, setSelected] = useState(workspace.primaryId);
  const [panel, setPanel] = useState<Panel>();
  const [error, setError] = useState<FinanceError>();
  const guard = useLeaveGuard();
  const registration =
    state.registrations.find(({ id }) => id === selected) ?? state.registrations[0];
  const registrationId = registration?.id ?? '';
  // The same projection as the home page, so both show identical balances.
  const home = registration
    ? getLiteHome(workspace, records, today, registrationId, 'month')
    : undefined;
  const balances = new Map(home?.accounts.map(({ key, balance }) => [key, balance]));
  const open = registration ? entryAccounts(state, registration) : [];
  const archived = state.accounts.filter(
    (row) =>
      row.archived &&
      (!row.registrationId || row.registrationId === registrationId) &&
      row.currency === home?.currency,
  );
  const active =
    panel && 'id' in panel ? state.accounts.find(({ id }) => id === panel.id) : undefined;
  const allowed = (permission: 'finance.update' | 'finance.archive') =>
    active !== undefined &&
    access.can(permission, target(active.registrationId ?? registrationId, active.id));
  const canCreate =
    registration !== undefined && access.can('finance.create', target(registrationId));
  function show(next?: Panel) {
    guard.reset();
    setError(undefined);
    setPanel(next);
  }

  const list = (items: typeof open) => (
    <ul className="divide-y divide-border">
      {items.map((account) => (
        <LiteRow
          key={account.id}
          onSelect={() => show({ mode: 'view', id: account.id })}
          title={labels.account(account.id, account.name)}
          detail={[finance(account.type), account.bank, account.maskedNumber]
            .filter(Boolean)
            .join(' · ')}
          amount={money(balances.get(account.id) ?? 0n, account.currency)}
        />
      ))}
    </ul>
  );

  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-4">
      <PageHeader
        title={t('title')}
        description={company.name}
        actions={<Badge tone="warning">{t('demo')}</Badge>}
      />
      {state.registrations.length > 1 && (
        <ChoiceBar
          label={t('registration')}
          value={registrationId}
          options={state.registrations.map((row) => ({
            value: row.id,
            label: labels.registration(row) + ' · ' + currencyByJurisdiction[row.jurisdiction],
          }))}
          onValueChange={setSelected}
        />
      )}
      {canCreate && (
        <Button size="lg" className="sm:w-fit" onClick={() => show({ mode: 'new' })}>
          <Plus aria-hidden="true" />
          {t('add')}
        </Button>
      )}
      <Card className="grid gap-3">
        {home && open.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-muted-foreground">{t('total')}</h2>
            <p className="text-3xl font-bold tabular-nums wrap-anywhere">
              {money(home.cash, home.currency)}
            </p>
          </div>
        )}
        {open.length ? list(open) : <EmptyState title={t('empty')} description={t('emptyHint')} />}
      </Card>
      {archived.length > 0 && (
        <details className="rounded-lg border border-border bg-card p-4">
          <summary className="min-h-8 cursor-pointer font-semibold">
            {t('archived', { count: archived.length })}
          </summary>
          {list(archived)}
        </details>
      )}
      <Dialog
        responsive
        open={panel?.mode === 'new' || Boolean(active)}
        onOpenChange={(value) => {
          if (!value && guard.mayClose()) show();
        }}
        title={t(`panel.${panel?.mode ?? 'view'}`)}
        description={t('context', { name: company.name })}
        closeLabel={shell('close')}
      >
        {guard.asking && <LeaveNotice onStay={guard.stay} onLeave={() => show()} />}
        {panel?.mode === 'new' ? (
          <LiteAccountForm
            session={session}
            registrationId={registrationId}
            onDirty={guard.setDirty}
            onSaved={(id) => show({ mode: 'view', id })}
          />
        ) : !active ? null : panel?.mode === 'edit' ? (
          <LiteAccountForm
            session={session}
            registrationId={registrationId}
            account={active}
            label={labels.account(active.id, active.name)}
            onDirty={guard.setDirty}
            onSaved={(id) => show({ mode: 'view', id })}
          />
        ) : (
          <div className="grid gap-4">
            <div>
              <p className="text-3xl font-bold tabular-nums wrap-anywhere">
                {money(balances.get(active.id) ?? 0n, active.currency)}
              </p>
              <p className="font-semibold break-words">{labels.account(active.id, active.name)}</p>
              {active.archived && <Badge>{finance('archived')}</Badge>}
            </div>
            <DetailList
              rows={[
                [finance('type'), finance(active.type)],
                [finance('openingDate'), date(active.openingDate)],
                [finance('openingAmount'), active.openingAmount + ' ' + active.currency],
                [finance('bankName'), active.bank || finance('none')],
                [finance('maskedNumber'), active.maskedNumber || finance('none')],
              ]}
            />
            <Link
              className="w-fit text-sm font-semibold text-primary underline underline-offset-4"
              href={'/transactions?account=' + encodeURIComponent(active.id)}
            >
              {t('operations')}
            </Link>
            {error && <FormError>{finance(error)}</FormError>}
            {active.id !== 'unassigned' && allowed('finance.update') && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => show({ mode: 'edit', id: active.id })}>
                  {finance('edit')}
                </Button>
                {allowed('finance.archive') && (
                  <Button
                    variant="outline"
                    onClick={async () =>
                      setError(
                        await save({
                          entity: 'accounts',
                          value: {
                            ...active,
                            name: labels.account(active.id, active.name),
                            archived: !active.archived,
                          },
                        }),
                      )
                    }
                  >
                    {finance(active.archived ? 'restore' : 'archive')}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
