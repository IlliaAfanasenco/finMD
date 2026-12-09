'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Input, Select, Textarea } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { inScope, reconciliationStatuses, type AccountingPeriod } from '@/domain/accounting/model';
import { documentsFor, financeFor } from '@/domain/accounting/sources';
import type { AccountingSession } from '../use-accounting';
import {
  AccountingLink,
  AccountingTable,
  ActionNotice,
  Field,
  SourceLink,
  useAccountingAction,
} from './common';

export function ReconciliationPage({
  session,
  period,
}: {
  session: AccountingSession;
  period: AccountingPeriod;
}) {
  const t = useTranslations('Accounting');
  const [selected, setSelected] = useState('');
  const [filter, setFilter] = useState('');
  const action = useAccountingAction(session);
  const transactions = financeFor(session.sources, period);
  const matches = session.state.reconciliations.filter(
    (row) => inScope(row, period) && row.periodId === period.id,
  );
  const current = transactions.find((row) => row.id === selected);
  const match = matches.find((row) => row.transactionId === current?.id);
  const rows = transactions.filter(
    (row) =>
      !filter ||
      (matches.find((item) => item.transactionId === row.id)?.status ?? 'unmatched') === filter,
  );
  const entries = session.state.entries.filter(
    (row) =>
      inScope(row, period) &&
      row.status === 'posted' &&
      row.kind !== 'reversal' &&
      row.transactionId === current?.id,
  );
  const docs = documentsFor(session.sources, period).filter((row) =>
    current?.documentIds.includes(row.id),
  );
  const invoices = session.sources.invoices.filter(
    (row) =>
      row.companyId === period.companyId &&
      row.registrationId === period.registrationId &&
      row.currency === current?.currency &&
      row.state !== 'cancelled',
  );
  const payments = session.sources.payments.filter(
    (row) => row.companyId === period.companyId && row.transactionId === current?.id,
  );
  const writeable = period.status === 'open' || period.status === 'review';
  return (
    <div className="grid gap-4">
      <ActionNotice notice={action.notice} />
      <p className="text-sm text-muted-foreground">{t('reconciliationHint')}</p>
      <div className="max-w-xs">
        <Field label={t('status')}>
          <Select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">{t('all')}</option>
            {reconciliationStatuses.map((status) => (
              <option value={status} key={status}>
                {t(`reconciliation.${status}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <AccountingTable
        label={t('sections.reconciliation')}
        headers={[t('transaction'), t('status'), t('bankReference'), t('action')]}
        empty={!rows.length}
      >
        {rows.map((row) => {
          const saved = matches.find((item) => item.transactionId === row.id);
          return (
            <tr key={row.id}>
              <td>
                <SourceLink kind="transactions" id={row.id}>
                  {row.number} · {row.description}
                </SourceLink>
              </td>
              <td>{t(`reconciliation.${saved?.status ?? 'unmatched'}`)}</td>
              <td>{saved?.bankReference || '—'}</td>
              <td>
                <Button variant="outline" size="sm" onClick={() => setSelected(row.id)}>
                  {t(writeable ? 'reconcile' : 'details')}
                </Button>
              </td>
            </tr>
          );
        })}
      </AccountingTable>
      {current && (
        <Card>
          <form
            key={current.id}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              const value = (key: string) => String(fields.get(key) ?? '');
              const status = reconciliationStatuses.find((item) => item === value('status'));
              if (!status) return;
              void action.run({
                type: 'reconcile',
                periodId: period.id,
                values: {
                  transactionId: current.id,
                  status,
                  bankReference: value('bankReference'),
                  entryId: value('entry') || undefined,
                  documentId: value('document') || undefined,
                  invoiceId: value('invoice') || undefined,
                  note: value('note'),
                },
              });
            }}
          >
            <h2 className="text-section font-semibold">
              {current.number} · {current.description}
            </h2>
            <fieldset disabled={!writeable || action.busy} className="grid gap-3 md:grid-cols-2">
              <Field label={t('status')}>
                <Select name="status" defaultValue={match?.status ?? 'unmatched'}>
                  {reconciliationStatuses.map((status) => (
                    <option value={status} key={status}>
                      {t(`reconciliation.${status}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('bankReference')}>
                <Input name="bankReference" maxLength={200} defaultValue={match?.bankReference} />
              </Field>
              <Field label={t('entry')}>
                <Select name="entry" defaultValue={match?.entryId ?? ''}>
                  <option value="">{t('select')}</option>
                  {entries.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.postingDate} · {row.memo}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('document')}>
                <Select name="document" defaultValue={match?.documentId ?? ''}>
                  <option value="">{t('select')}</option>
                  {docs.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('invoice')}>
                <Select name="invoice" defaultValue={match?.invoiceId ?? ''}>
                  <option value="">{t('select')}</option>
                  {invoices.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.number}
                      {payments.some((payment) => payment.invoiceId === row.id)
                        ? ' · ' + t('paymentLinked')
                        : ''}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('evidence')}>
                <Textarea name="note" maxLength={2000} defaultValue={match?.note} />
              </Field>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3">
              {writeable && (
                <Button type="submit" disabled={action.busy}>
                  {t('save')}
                </Button>
              )}
              <Button variant="outline" onClick={() => setSelected('')}>
                {t('hideDetails')}
              </Button>
              {match?.entryId &&
                entries
                  .filter(({ id }) => id === match.entryId)
                  .map((row) => (
                    <AccountingLink
                      key={row.id}
                      to="journal"
                      period={session.periods.find(({ id }) => id === row.periodId)}
                      query={{ record: row.id }}
                    >
                      {row.memo}
                    </AccountingLink>
                  ))}
              {match?.documentId && (
                <SourceLink kind="documents" id={match.documentId}>
                  {t('document')}
                </SourceLink>
              )}
              {match?.invoiceId && (
                <SourceLink kind="invoices" id={match.invoiceId}>
                  {t('invoice')}
                </SourceLink>
              )}
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
