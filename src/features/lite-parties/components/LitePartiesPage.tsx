'use client';

import { useState } from 'react';
import { Mail, Phone, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { PageHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { minor } from '@/domain/finance/money';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';
import { LiteInvoiceForm } from '@/features/lite-invoices/components/LiteInvoiceForm';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import { Link } from '@/i18n/navigation';
import { liteParties } from '../lite-parties';
import { LitePartyForm } from './LitePartyForm';

const pageSize = 25;
type Panel = { mode: 'new' } | { mode: 'view' | 'edit' | 'invoice'; id: string };

export function LitePartiesPage({
  session,
  create,
}: {
  session: FinanceSession;
  create?: boolean;
}) {
  const t = useTranslations('LiteParties');
  const finance = useTranslations('Finance');
  const shell = useTranslations('Shell');
  const labels = useFinanceLabels();
  const { money, date } = useFinanceFormat();
  const { workspace, company, today, access, target, save } = session;
  const { state } = workspace;
  const [selected, setSelected] = useState(workspace.primaryId);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [panel, setPanel] = useState<Panel | undefined>(create ? { mode: 'new' } : undefined);
  const [error, setError] = useState<FinanceError>();
  const guard = useLeaveGuard();
  const registration =
    state.registrations.find(({ id }) => id === selected) ?? state.registrations[0];
  const registrationId = registration?.id ?? '';
  const currency = registration
    ? currencyByJurisdiction[registration.jurisdiction]
    : workspace.currency;
  const rows = liteParties(state, registrationId, today, query);
  const active =
    panel && 'id' in panel ? state.parties.find(({ id }) => id === panel.id) : undefined;
  const debts = liteParties(state, registrationId, today, '').find(
    (row) => row.party.id === active?.id,
  );
  const allowed = (permission: 'finance.update' | 'finance.archive') =>
    active !== undefined &&
    access.can(permission, target(active.registrationId ?? registrationId, active.id));
  const canCreate =
    registration !== undefined && access.can('finance.create', target(registrationId));
  const recent = active
    ? state.transactions
        .filter((row) => row.partyId === active.id && row.registrationId === registrationId)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5)
    : [];
  function show(next?: Panel) {
    guard.reset();
    setError(undefined);
    setPanel(next);
  }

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
        <SearchInput
          aria-label={t('search')}
          placeholder={t('search')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setLimit(pageSize);
          }}
        />
        {rows.length ? (
          <ul className="divide-y divide-border">
            {rows.slice(0, limit).map(({ party, weOwe, owesUs }) => (
              <li key={party.id}>
                <button
                  type="button"
                  onClick={() => show({ mode: 'view', id: party.id })}
                  className="grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-sm py-2.5 text-start hover:text-primary"
                >
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-sm font-semibold wrap-anywhere">{party.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {finance(party.role)}
                      {party.archived && ' · ' + finance('archived')}
                    </span>
                  </span>
                  <span className="grid justify-items-end gap-1 text-xs tabular-nums">
                    {owesUs > 0n && (
                      <span className="font-semibold text-success">
                        {t('owesUs', { amount: money(owesUs, currency) })}
                      </span>
                    )}
                    {weOwe > 0n && (
                      <span className="font-semibold text-warning">
                        {t('weOwe', { amount: money(weOwe, currency) })}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={t(query ? 'emptySearch' : 'empty')}
            description={query ? undefined : t('emptyHint')}
          />
        )}
        {rows.length > limit && (
          <Button variant="outline" onClick={() => setLimit(limit + pageSize)}>
            {t('showMore', { count: rows.length - limit })}
          </Button>
        )}
      </Card>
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
          <LitePartyForm
            session={session}
            registrationId={registrationId}
            onDirty={guard.setDirty}
            onSaved={(id) => show({ mode: 'view', id })}
          />
        ) : !active ? null : panel?.mode === 'edit' ? (
          <LitePartyForm
            session={session}
            registrationId={registrationId}
            party={active}
            onDirty={guard.setDirty}
            onSaved={(id) => show({ mode: 'view', id })}
          />
        ) : panel?.mode === 'invoice' ? (
          <LiteInvoiceForm
            session={session}
            registrationId={registrationId}
            side={active.role === 'supplier' ? 'toPay' : 'toReceive'}
            partyName={active.name}
            onDirty={guard.setDirty}
            onSaved={() => show({ mode: 'view', id: active.id })}
          />
        ) : (
          <div className="grid gap-4">
            <div>
              <p className="text-section font-semibold wrap-anywhere">{active.name}</p>
              <p className="text-sm text-muted-foreground">
                {finance(active.role)}
                {active.archived && ' · ' + finance('archived')}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <p className="rounded-md bg-muted p-3">
                {t('owesUsLabel')}
                <strong className="block text-base tabular-nums">
                  {money(debts?.owesUs ?? 0n, currency)}
                </strong>
              </p>
              <p className="rounded-md bg-muted p-3">
                {t('weOweLabel')}
                <strong className="block text-base tabular-nums">
                  {money(debts?.weOwe ?? 0n, currency)}
                </strong>
              </p>
            </div>
            {(active.phone || active.email) && (
              <ul className="grid gap-1 text-sm">
                {active.phone && (
                  <li>
                    <a
                      className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary"
                      href={'tel:' + active.phone.replace(/[^+\d]/g, '')}
                    >
                      <Phone aria-hidden="true" className="size-4" />
                      {active.phone}
                    </a>
                  </li>
                )}
                {active.email && (
                  <li>
                    <a
                      className="inline-flex min-h-11 items-center gap-2 font-semibold break-all text-primary"
                      href={'mailto:' + active.email}
                    >
                      <Mail aria-hidden="true" className="size-4 shrink-0" />
                      {active.email}
                    </a>
                  </li>
                )}
              </ul>
            )}
            {recent.length > 0 && (
              <ul className="grid gap-1 text-sm">
                {recent.map((row) => (
                  <li key={row.id}>
                    <Link
                      className="text-primary underline underline-offset-4"
                      href={'/transactions?record=' + encodeURIComponent(row.id)}
                    >
                      {date(row.date)} · {money(minor(row.amount), row.currency)}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {error && <FormError>{finance(error)}</FormError>}
            <div className="flex flex-wrap gap-2">
              {canCreate && !active.archived && (
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => show({ mode: 'invoice', id: active.id })}
                >
                  {t(active.role === 'supplier' ? 'addBill' : 'addInvoice')}
                </Button>
              )}
              {allowed('finance.update') && (
                <Button variant="outline" onClick={() => show({ mode: 'edit', id: active.id })}>
                  {finance('edit')}
                </Button>
              )}
              {allowed('finance.update') && allowed('finance.archive') && (
                <Button
                  variant="outline"
                  onClick={async () =>
                    setError(
                      await save({
                        entity: 'parties',
                        allowDuplicate: true,
                        value: { ...active, archived: !active.archived },
                      }),
                    )
                  }
                >
                  {finance(active.archived ? 'restore' : 'archive')}
                </Button>
              )}
            </div>
            <Link
              className="w-fit text-sm font-semibold text-primary underline underline-offset-4"
              href={'/counterparties/' + encodeURIComponent(active.id)}
            >
              {t('allDetails')}
            </Link>
          </div>
        )}
      </Dialog>
    </div>
  );
}
