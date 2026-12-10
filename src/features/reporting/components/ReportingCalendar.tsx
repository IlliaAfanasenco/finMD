import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { DatePicker, Input, Select } from '@/components/forms/Controls';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { inScope } from '@/domain/accounting/model';
import { obligationStatuses, type ReportingObligation } from '@/domain/reporting/obligations';
import { useReportingActions, type ReportingSession } from '../use-reporting';
import { ActionFeedback, Field, ReportLink } from './common';

export function ReportingCalendar({
  rows,
  session,
  initialMonth,
}: {
  rows: ReportingObligation[];
  session: ReportingSession;
  initialMonth: string | null;
}) {
  const t = useTranslations('Reporting');
  const fmt = useFormatter();
  const [authority, setAuthority] = useState('');
  const [status, setStatus] = useState('');
  const [view, setView] = useState('month');
  const [month, setMonth] = useState(
    initialMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(initialMonth)
      ? initialMonth
      : (session.period?.end ?? session.finance.today).slice(0, 7),
  );
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(session.finance.today);
  const [reportId, setReportId] = useState('');
  const actions = useReportingActions(session);
  const scope = session.scope;
  const filtered = rows.filter(
    (row) => (!authority || row.authority === authority) && (!status || row.status === status),
  );
  const reminders = scope
    ? session.reportingState.reminders.filter((row) => inScope(row, scope))
    : [];
  const prefix = view === 'year' ? month.slice(0, 4) : month;
  const events = [
    ...filtered.flatMap((row) =>
      (['filing', 'payment'] as const).flatMap((kind) =>
        row[kind]
          ? [
              {
                key: row.id + kind,
                date: row[kind],
                title: row.title,
                kind,
                reportId: undefined,
                source: row.source,
              },
            ]
          : [],
      ),
    ),
    ...(!authority && !status
      ? reminders.map((row) => ({
          key: row.id,
          date: row.date,
          title: row.title,
          kind: 'internal' as const,
          reportId: row.reportId,
          source: undefined,
        }))
      : []),
  ]
    .filter((row) => row.date.startsWith(prefix))
    .toSorted((a, b) => a.date.localeCompare(b.date));
  const first = new Date(month + '-01T12:00:00Z');
  const blanks = (first.getUTCDay() + 6) % 7;
  const last = new Date(first);
  last.setUTCMonth(first.getUTCMonth() + 1, 0);
  const months = Array.from(
    { length: 12 },
    (_, index) => `${prefix}-${String(index + 1).padStart(2, '0')}`,
  );
  const days = Array.from(
    { length: last.getUTCDate() },
    (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`,
  );

  return (
    <div className="grid min-w-0 gap-4">
      <Card className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label={t('calendarView')}>
            {(props) => (
              <Select {...props} value={view} onChange={(e) => setView(e.target.value)}>
                <option value="month">{t('monthView')}</option>
                <option value="year">{t('yearView')}</option>
                <option value="list">{t('listView')}</option>
              </Select>
            )}
          </Field>
          <Field label={t('calendarMonth')}>
            {(props) => (
              <Input
                {...props}
                type="month"
                value={month}
                onChange={(e) => {
                  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) setMonth(e.target.value);
                }}
              />
            )}
          </Field>
          <Field label={t('authority')}>
            {(props) => (
              <Select {...props} value={authority} onChange={(e) => setAuthority(e.target.value)}>
                <option value="">{t('all')}</option>
                {[...new Set(rows.map((row) => row.authority))].sort().map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('statusLabel')}>
            {(props) => (
              <Select {...props} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">{t('all')}</option>
                {obligationStatuses.map((option) => (
                  <option key={option} value={option}>
                    {t(`obligationStatus.${option}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {view === 'month' && (
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 7 }, (_, index) => (
              <div key={index} className="truncate p-1 text-center text-xs text-muted-foreground">
                {fmt.dateTime(new Date(Date.UTC(2024, 0, index + 1, 12)), {
                  weekday: 'short',
                  timeZone: 'UTC',
                })}
              </div>
            ))}
            {Array.from({ length: blanks }, (_, index) => (
              <div key={index} aria-hidden="true" />
            ))}
            {days.map((day) => {
              const count = events.filter((event) => event.date === day).length;
              return (
                <div
                  key={day}
                  className="grid min-h-10 place-items-center rounded-md border border-border p-1 text-sm"
                >
                  <time dateTime={day}>{Number(day.slice(-2))}</time>
                  {count > 0 && (
                    <a
                      className="font-semibold text-primary underline"
                      aria-label={t('dayEvents', { date: day, count })}
                      href={'#date-' + day}
                    >
                      {count}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {view === 'year' && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">
            {months.map((value) => (
              <Button
                variant="outline"
                key={value}
                onClick={() => {
                  setMonth(value);
                  setView('month');
                }}
              >
                <span className="truncate">
                  {fmt.dateTime(new Date(value + '-01T12:00:00Z'), {
                    month: 'short',
                    timeZone: 'UTC',
                  })}
                </span>
                <span>{events.filter((row) => row.date.startsWith(value)).length}</span>
              </Button>
            ))}
          </div>
        )}
        {!events.length && <p className="text-sm text-muted-foreground">{t('emptyCalendar')}</p>}
        <ul className="grid gap-2">
          {events.map((event, index) => {
            const report = session.reports.find((item) => item.id === event.reportId);
            return (
              <li
                id={events[index - 1]?.date !== event.date ? 'date-' + event.date : undefined}
                key={event.key}
                className="grid gap-1 rounded-md border border-border p-3 text-sm sm:grid-cols-[auto_1fr_auto]"
              >
                <time dateTime={event.date}>{event.date}</time>
                <strong className="wrap-anywhere">{event.title}</strong>
                <Badge className="w-fit">{t(`calendarEvent.${event.kind}`)}</Badge>
                {report && <ReportLink report={report}>{t('openReport')}</ReportLink>}
                {event.source && (
                  <a
                    href={event.source}
                    className="text-primary underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('officialSource')}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card className="grid gap-4">
        <h2 className="font-semibold">{t('newReminder')}</h2>
        <form
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void actions.run({
              type: 'reminder',
              input: { date, title, reportId: reportId || undefined },
            });
          }}
        >
          <Field label={t('reminderTitle')}>
            {(props) => (
              <Input
                {...props}
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            )}
          </Field>
          <Field label={t('reminderDate')}>
            {(props) => (
              <DatePicker
                {...props}
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            )}
          </Field>
          <Field label={t('linkedReport')}>
            {(props) => (
              <Select {...props} value={reportId} onChange={(e) => setReportId(e.target.value)}>
                <option value="">{t('noLink')}</option>
                {session.reports.map((report) => (
                  <option key={report.id} value={report.id}>
                    {t('demoTitle')} · {report.context.start} · {report.id.slice(0, 8)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div>
            <Button type="submit" disabled={actions.busy}>
              {t('saveReminder')}
            </Button>
          </div>
        </form>
        <ActionFeedback feedback={actions.feedback} />
      </Card>
      <Card className="grid gap-2">
        <h2 className="font-semibold">{t('obligationDates')}</h2>
        <p className="text-sm text-muted-foreground">{t('unknownDates')}</p>
        {session.period && (
          <p className="text-sm">
            {session.period.start} → {session.period.end}
          </p>
        )}
        <ul className="grid gap-2 sm:grid-cols-2">
          {filtered.map((row) => (
            <li key={row.id} className="grid gap-1 rounded-md border border-border p-2 text-sm">
              <strong className="wrap-anywhere">{row.title}</strong>
              <span>{t(`obligationStatus.${row.status}`)}</span>
              <span>
                {t('calendarEvent.filing')} · {row.filing ?? t('unknown')}
              </span>
              <span>
                {t('calendarEvent.payment')} · {row.payment ?? t('unknown')}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
