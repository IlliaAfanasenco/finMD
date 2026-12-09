'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CurrencyInput, DatePicker, Input, Select } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { assetStatuses, inScope, type AccountingPeriod } from '@/domain/accounting/model';
import { documentsFor } from '@/domain/accounting/sources';
import { minor } from '@/domain/finance/money';
import type { AccountingSession } from '../use-accounting';
import {
  AccountingLink,
  AccountingTable,
  ActionNotice,
  Field,
  SourceLink,
  useAccountingAction,
  useAccountingMoney,
} from './common';

export function FixedAssetsPage({
  session,
  period,
}: {
  session: AccountingSession;
  period: AccountingPeriod;
}) {
  const t = useTranslations('Accounting');
  const money = useAccountingMoney(period.currency);
  const action = useAccountingAction(session);
  const [selected, setSelected] = useState<string>();
  const writeable = period.status === 'open' || period.status === 'review';
  const rows = session.state.assets.filter(
    (row) => inScope(row, period) && row.acquiredOn <= period.end,
  );
  const current = rows.find((row) => row.id === selected);
  const docs = documentsFor(session.sources, period);
  const entries = session.state.entries.filter(
    (row) => inScope(row, period) && row.status === 'posted' && row.postingDate <= period.end,
  );

  return (
    <div className="grid gap-4">
      <ActionNotice notice={action.notice} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t('assetsHint')}</p>
        {writeable && <Button onClick={() => setSelected('')}>{t('newAsset')}</Button>}
      </div>
      <AccountingTable
        label={t('sections.assets')}
        headers={[t('inventoryNumber'), t('name'), t('amount'), t('status'), t('document')]}
        empty={!rows.length}
      >
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="whitespace-nowrap">{row.inventoryNumber}</td>
            <td>
              <Button variant="ghost" size="sm" onClick={() => setSelected(row.id)}>
                {row.name}
              </Button>
            </td>
            <td className="whitespace-nowrap">{money(minor(row.amount))}</td>
            <td>{t(`assetStatuses.${row.status}`)}</td>
            <td>
              <SourceLink kind="documents" id={row.documentId}>
                {docs.find(({ id }) => id === row.documentId)?.title ?? t('document')}
              </SourceLink>
            </td>
          </tr>
        ))}
      </AccountingTable>
      {selected !== undefined && (
        <Card>
          <form
            key={selected}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              const value = (key: string) => String(fields.get(key) ?? '');
              const status = assetStatuses.find((item) => item === value('status'));
              if (!status) return;
              void action.run(
                {
                  type: 'saveAsset',
                  id: current?.id,
                  periodId: period.id,
                  values: {
                    name: value('name'),
                    inventoryNumber: value('inventoryNumber'),
                    category: value('category'),
                    acquiredOn: current?.acquiredOn ?? value('acquiredOn'),
                    amount: value('amount').replace(',', '.'),
                    documentId: value('documentId'),
                    location: value('location'),
                    custodian: value('custodian'),
                    status,
                    disposedOn: value('disposedOn') || undefined,
                    entryIds: fields.getAll('entries').map(String),
                  },
                },
                () => setSelected(undefined),
              );
            }}
          >
            <h2 className="text-section font-semibold">{current?.name ?? t('newAsset')}</h2>
            <fieldset
              disabled={!writeable || action.busy}
              className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            >
              <Field label={t('name')}>
                <Input name="name" required maxLength={200} defaultValue={current?.name} />
              </Field>
              <Field label={t('inventoryNumber')}>
                <Input
                  name="inventoryNumber"
                  required
                  maxLength={100}
                  defaultValue={current?.inventoryNumber}
                />
              </Field>
              <Field label={t('category')}>
                <Input name="category" required maxLength={100} defaultValue={current?.category} />
              </Field>
              <Field label={t('acquiredOn')}>
                <DatePicker
                  name="acquiredOn"
                  readOnly={Boolean(current)}
                  required
                  min={current ? undefined : period.start}
                  max={period.end}
                  defaultValue={current?.acquiredOn ?? period.start}
                />
              </Field>
              <Field label={t('amount')}>
                <CurrencyInput
                  name="amount"
                  required
                  currency={period.currency}
                  defaultValue={current?.amount}
                />
              </Field>
              <Field label={t('document')}>
                <Select required name="documentId" defaultValue={current?.documentId ?? ''}>
                  <option value="">{t('select')}</option>
                  {docs.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('location')}>
                <Input name="location" required maxLength={200} defaultValue={current?.location} />
              </Field>
              <Field label={t('custodian')}>
                <Input
                  name="custodian"
                  required
                  maxLength={200}
                  defaultValue={current?.custodian}
                />
              </Field>
              <Field label={t('status')}>
                <Select name="status" defaultValue={current?.status ?? 'inUse'}>
                  {assetStatuses.map((status) => (
                    <option key={status} value={status}>
                      {t(`assetStatuses.${status}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('disposedOn')}>
                <DatePicker name="disposedOn" max={period.end} defaultValue={current?.disposedOn} />
              </Field>
            </fieldset>
            <fieldset
              disabled={!writeable || action.busy}
              className="grid max-h-48 gap-2 overflow-auto text-sm"
            >
              <legend className="mb-1 font-semibold">{t('linkedEntries')}</legend>
              {entries.map((row) => (
                <div key={row.id} className="flex flex-wrap items-start gap-2">
                  <input
                    type="checkbox"
                    name="entries"
                    value={row.id}
                    defaultChecked={current?.entryIds.includes(row.id)}
                    aria-label={row.memo}
                    className="mt-1"
                  />
                  <AccountingLink
                    to={row.kind.startsWith('opening') ? 'opening-balances' : 'journal'}
                    period={session.periods.find(({ id }) => id === row.periodId)}
                    query={{ record: row.id }}
                  >
                    {row.memo}
                  </AccountingLink>
                </div>
              ))}
            </fieldset>
            <div className="flex flex-wrap gap-2">
              {writeable && (
                <Button type="submit" disabled={action.busy}>
                  {t('save')}
                </Button>
              )}
              <Button variant="outline" onClick={() => setSelected(undefined)}>
                {t('hideDetails')}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
