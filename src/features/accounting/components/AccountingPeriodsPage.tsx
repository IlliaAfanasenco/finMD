'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { DatePicker, Textarea } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { addDays, firstOfMonth } from '@/domain/finance/calendar';
import { checkItems, inScope, type AccountingPeriod } from '@/domain/accounting/model';
import { overview } from '@/domain/accounting/review';
import type { AccountingSession } from '../use-accounting';
import { AccountingAuditHistory } from './AuditHistory';
import {
  AccountingLink,
  AccountingTable,
  ActionNotice,
  Field,
  useAccountingAction,
} from './common';

export function AccountingPeriodsPage({ session }: { session: AccountingSession }) {
  const t = useTranslations('Accounting');
  const action = useAccountingAction(session);
  const start = firstOfMonth(session.finance.today);
  const end = addDays(firstOfMonth(session.finance.today, 1), -1);
  const allowCreate =
    session.scope &&
    session.finance.access.can(
      'accounting.create',
      session.finance.target(session.scope.registrationId),
    );
  return (
    <div className="grid gap-4">
      <ActionNotice notice={action.notice} />
      {allowCreate && (
        <Card>
          <form
            className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void action.run({
                type: 'createPeriod',
                start: String(form.get('start')),
                end: String(form.get('end')),
              });
            }}
          >
            <Field label={t('start')}>
              <DatePicker required name="start" defaultValue={start} />
            </Field>
            <Field label={t('end')}>
              <DatePicker required name="end" defaultValue={end} />
            </Field>
            <Button type="submit" disabled={action.busy}>
              {t('createPeriod')}
            </Button>
          </form>
        </Card>
      )}
      <AccountingTable
        label={t('sections.periods')}
        headers={[t('start'), t('end'), t('status'), t('chartVersion'), t('action')]}
        empty={!session.periods.length}
      >
        {session.periods.map((period) => (
          <tr key={period.id}>
            <td>{period.start}</td>
            <td>{period.end}</td>
            <td>{t(`periodStatuses.${period.status}`)}</td>
            <td>{period.chartVersion}</td>
            <td>
              <AccountingLink to="closing" period={period}>
                {t('details')}
              </AccountingLink>
            </td>
          </tr>
        ))}
      </AccountingTable>
      <Card>
        <h2 className="text-section font-semibold">{t('history')}</h2>
        <AccountingAuditHistory
          events={
            session.scope
              ? session.state.audit.filter(
                  (event) =>
                    session.scope &&
                    inScope(event, session.scope) &&
                    event.entityId === event.periodId,
                )
              : []
          }
        />
      </Card>
    </div>
  );
}

const automaticChecks = [
  'documentsDone',
  'financeReviewed',
  'queueEmpty',
  'draftsReviewed',
  'balanced',
  'sourcesValid',
  'reconciliationDone',
] as const;

export function PeriodClosingPage({
  session,
  period,
}: {
  session: AccountingSession;
  period: AccountingPeriod;
}) {
  const t = useTranslations('Accounting');
  const [reason, setReason] = useState('');
  const action = useAccountingAction(session);
  const data = overview(session.state, period, session.sources);
  const laterClosed = session.periods.some(
    (item) => item.start > period.end && item.status === 'closed',
  );
  const earlierOpen = session.periods.some(
    (item) => item.end < period.start && item.status !== 'closed',
  );
  const documentsReady = session.finance.documentStatus === 'ready';
  const writeable =
    documentsReady && !laterClosed && (period.status === 'open' || period.status === 'review');
  const update = (status: AccountingPeriod['status'], reason?: string) =>
    void action.run({ type: 'periodStatus', status, periodId: period.id, reason }, () =>
      setReason(''),
    );
  return (
    <div className="grid gap-4">
      <ActionNotice notice={action.notice} />
      <p className="text-sm text-muted-foreground">{t('closingHint')}</p>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="grid content-start gap-3">
          <h2 className="text-section font-semibold">{t('checklist')}</h2>
          <ol className="grid gap-2 text-sm">
            {automaticChecks.map((key) => (
              <li
                key={key}
                className="flex items-start justify-between gap-3 border-b border-border pb-2"
              >
                {t(`checks.${key}`)}
                <strong className={data.checks[key] ? 'text-foreground' : 'text-error'}>
                  {t(
                    !data.applicableChecks[key]
                      ? 'notApplicable'
                      : data.checks[key]
                        ? 'passed'
                        : 'blocked',
                  )}
                </strong>
              </li>
            ))}
          </ol>
          <fieldset
            disabled={
              !writeable ||
              action.busy ||
              !session.finance.access.can(
                'periods.close',
                session.finance.target(period.registrationId, undefined, undefined, period.id),
              )
            }
            className="grid gap-3 text-sm"
          >
            <legend className="pb-2 font-semibold">{t('manualReview')}</legend>
            {checkItems.map((key) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={period.checks[key]}
                  onChange={(e) =>
                    void action.run({
                      type: 'checklist',
                      periodId: period.id,
                      checks: { [key]: e.target.checked },
                    })
                  }
                />
                {t(`checks.${key}`)}
              </label>
            ))}
          </fieldset>
        </Card>
        <Card className="grid content-start gap-3">
          <h2 className="text-section font-semibold">{t('blockers')}</h2>
          {!documentsReady && <p className="text-sm text-error">{t('documentUnavailable')}</p>}
          {data.ready && !earlierOpen && documentsReady ? (
            <p className="text-sm">{t('noBlockers')}</p>
          ) : (
            <ul className="grid gap-1 text-sm text-error">
              {automaticChecks
                .filter((key) => !data.checks[key])
                .map((key) => (
                  <li key={key}>{t(`checks.${key}`)}</li>
                ))}
              {checkItems
                .filter((key) => !period.checks[key])
                .map((key) => (
                  <li key={key}>{t(`checks.${key}`)}</li>
                ))}
              {earlierOpen && <li>{t('earlierOpen')}</li>}
            </ul>
          )}
          <h2 className="text-section font-semibold">{t('warnings')}</h2>
          <p className="text-sm text-muted-foreground">
            {t(data.posted.length ? 'noWarnings' : 'noPostings')}
          </p>
          <div className="flex flex-wrap gap-2">
            {period.status === 'open' && (
              <Button
                disabled={
                  !writeable ||
                  action.busy ||
                  !session.finance.access.can(
                    'periods.close',
                    session.finance.target(period.registrationId, undefined, undefined, period.id),
                  )
                }
                onClick={() => update('review')}
              >
                {t('beginReview')}
              </Button>
            )}
            {period.status === 'review' && (
              <>
                <Button
                  disabled={!writeable || action.busy || !data.ready}
                  onClick={() => update('ready')}
                >
                  {t('markReady')}
                </Button>
                <Button
                  variant="outline"
                  disabled={
                    !writeable ||
                    action.busy ||
                    !session.finance.access.can(
                      'periods.close',
                      session.finance.target(
                        period.registrationId,
                        undefined,
                        undefined,
                        period.id,
                      ),
                    )
                  }
                  onClick={() => update('open')}
                >
                  {t('backToOpen')}
                </Button>
              </>
            )}
            {period.status === 'ready' && (
              <>
                <Button
                  disabled={
                    action.busy ||
                    !documentsReady ||
                    !data.ready ||
                    earlierOpen ||
                    !session.finance.access.can(
                      'periods.close',
                      session.finance.target(
                        period.registrationId,
                        undefined,
                        undefined,
                        period.id,
                      ),
                    )
                  }
                  onClick={() => update('closed')}
                >
                  {t('closePeriod')}
                </Button>
                <Button variant="outline" disabled={action.busy} onClick={() => update('review')}>
                  {t('backToReview')}
                </Button>
              </>
            )}
          </div>
          {period.status === 'closed' &&
            session.finance.access.can(
              'periods.reopen',
              session.finance.target(period.registrationId, undefined, undefined, period.id),
            ) && (
              <form
                className="grid gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  update('open', reason);
                }}
              >
                <Field label={t('reason')}>
                  <Textarea
                    required
                    maxLength={2000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </Field>
                <div>
                  <Button type="submit" disabled={action.busy || laterClosed || !reason.trim()}>
                    {t('reopen')}
                  </Button>
                </div>
                {laterClosed && <p className="text-sm text-muted-foreground">{t('laterClosed')}</p>}
              </form>
            )}
        </Card>
      </div>
      <Card>
        <h2 className="text-section font-semibold">{t('history')}</h2>
        <AccountingAuditHistory
          events={session.state.audit.filter(
            (event) => inScope(event, period) && event.entityId === period.id,
          )}
        />
      </Card>
    </div>
  );
}
