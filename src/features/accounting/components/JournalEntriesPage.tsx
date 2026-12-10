'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { SearchInput, Select } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { chartVersion } from '@/domain/accounting/chart';
import {
  entryStatuses,
  inPeriod,
  inScope,
  type AccountingPeriod,
  type EntryInput,
  type JournalEntry,
} from '@/domain/accounting/model';
import { totals } from '@/domain/accounting/registers';
import { documentsFor } from '@/domain/accounting/sources';
import { overview } from '@/domain/accounting/review';
import { minor } from '@/domain/finance/money';
import type { AccountingSession } from '../use-accounting';
import { AccountingAuditHistory } from './AuditHistory';
import { blankEntry, JournalEntryForm } from './JournalEntryForm';
import {
  AccountingLink,
  AccountingTable,
  ActionNotice,
  ExportCsv,
  Field,
  SourceLink,
  useAccountingAction,
  useAccountingMoney,
} from './common';

type Editor = { initial: EntryInput; id?: string };
export function JournalEntriesPage({
  session,
  period,
  record,
  opening = false,
}: {
  session: AccountingSession;
  period: AccountingPeriod;
  record?: string;
  opening?: boolean;
}) {
  const t = useTranslations('Accounting');
  const money = useAccountingMoney(period.currency);
  const [editor, setEditor] = useState<Editor>();
  const [selected, setSelected] = useState(record);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [prior, setPrior] = useState(false);
  const action = useAccountingAction(session);
  const writeable = period.status === 'open' || period.status === 'review';
  const scoped = session.state.entries.filter((row) => inScope(row, period));
  const current = scoped
    .filter(
      (row) =>
        (row.periodId === period.id ||
          (prior && !opening && row.postingDate < period.start && row.status === 'posted')) &&
        row.kind.startsWith('opening') === opening,
    )
    .toSorted((a, b) => b.postingDate.localeCompare(a.postingDate));
  const entries = current.filter(
    (entry) =>
      (!status || entry.status === status) &&
      [
        entry.id,
        entry.memo,
        entry.operationDate,
        entry.postingDate,
        ...entry.lines.map((line) => line.accountId),
      ].some((value) => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),
  );
  const detail = scoped.find(({ id }) => id === selected);
  const chart = chartVersion(period);
  const documents = documentsFor(session.sources, period);
  const queue = opening ? [] : overview(session.state, period, session.sources).queue;
  const openingBase = current.find((row) => row.kind === 'opening' && row.status !== 'void');
  const canOpen = !session.periods.some((row) => row.start < period.start);
  const makeBase = () => blankEntry(period, session.finance.today);
  const entryHref = (row: JournalEntry) => session.periods.find(({ id }) => id === row.periodId);
  const eligible =
    detail?.status === 'posted' && !detail.kind.startsWith('opening') && detail.kind !== 'reversal';
  const samePeriod = detail?.periodId === period.id;
  const activeRelated =
    detail &&
    scoped.some(
      (row) => row.relatedId === detail.id && row.kind === 'reversal' && row.status !== 'void',
    );
  const headings = [
    t('postingDate'),
    t('memo'),
    t('kind'),
    t('status'),
    t('debit'),
    t('credit'),
    t('currency'),
  ];

  function related(
    kind: 'reversal' | 'supplement' | 'correction' | 'openingAdjustment',
    row: JournalEntry,
  ) {
    const initial = makeBase();
    const isOpening = kind === 'openingAdjustment';
    setEditor({
      initial: {
        ...initial,
        kind,
        relatedId: row.id,
        transactionId: row.transactionId,
        memo: t(`kinds.${kind}`) + ' · ' + row.memo.slice(0, 120),
        documentIds: row.documentIds.filter((id) => documents.some((doc) => doc.id === id)),
        operationDate: isOpening ? period.start : row.operationDate,
        postingDate: isOpening
          ? period.start
          : initial.postingDate < row.postingDate && inPeriod(row.postingDate, period)
            ? row.postingDate
            : initial.postingDate,
      },
    });
  }

  return (
    <div className="grid min-w-0 gap-4">
      <ActionNotice notice={action.notice} />
      {opening && <p className="text-sm text-muted-foreground">{t('openingHint')}</p>}
      {!opening && (
        <Card className="grid gap-3">
          <h2 className="text-section font-semibold">{t('queue')}</h2>
          <p className="text-sm text-muted-foreground">{t('queueHint')}</p>
          <AccountingTable
            label={t('queue')}
            empty={!queue.length}
            headers={[t('operationDate'), t('transaction'), t('documents'), t('action')]}
          >
            {queue.map((row) => {
              const draft = scoped.find(
                (entry) =>
                  entry.transactionId === row.id &&
                  entry.kind === 'primary' &&
                  (entry.status === 'checked' || entry.status === 'draft'),
              );
              return (
                <tr key={row.id}>
                  <td>{row.date}</td>
                  <td>
                    <SourceLink kind="transactions" id={row.id}>
                      {row.number} · {row.description}
                    </SourceLink>
                  </td>
                  <td>{row.documentIds.length}</td>
                  <td>
                    {draft ? (
                      <AccountingLink
                        to="journal"
                        period={entryHref(draft)}
                        query={{ record: draft.id }}
                      >
                        {t('details')}
                      </AccountingLink>
                    ) : (
                      writeable && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setEditor({
                              initial: {
                                ...makeBase(),
                                kind: 'primary',
                                transactionId: row.id,
                                memo: row.description,
                                operationDate: row.date,
                                postingDate: row.date,
                                documentIds: row.documentIds.filter((id) =>
                                  documents.some((document) => document.id === id),
                                ),
                              },
                            })
                          }
                        >
                          {t('newDraft')}
                        </Button>
                      )
                    )}
                  </td>
                </tr>
              );
            })}
          </AccountingTable>
        </Card>
      )}
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.5fr)_auto]">
        <Field label={t('search')}>
          <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} />
        </Field>
        <Field label={t('status')}>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('all')}</option>
            {entryStatuses.map((value) => (
              <option key={value} value={value}>
                {t(`entryStatuses.${value}`)}
              </option>
            ))}
          </Select>
        </Field>
        {writeable && (!opening || (canOpen && !openingBase)) && (
          <Button
            onClick={() =>
              setEditor({
                initial: opening
                  ? {
                      ...makeBase(),
                      kind: 'opening',
                      operationDate: period.start,
                      postingDate: period.start,
                    }
                  : makeBase(),
              })
            }
          >
            {t('newDraft')}
          </Button>
        )}
      </div>
      {!opening && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={prior}
            onChange={(event) => setPrior(event.target.checked)}
          />
          {t('includePrior')}
        </label>
      )}
      {editor && (
        <JournalEntryForm
          key={
            editor.id ??
            editor.initial.kind + (editor.initial.relatedId ?? editor.initial.transactionId ?? '')
          }
          initial={editor.initial}
          documents={documents}
          period={period}
          busy={action.busy}
          onCancel={() => setEditor(undefined)}
          onSave={(values) => {
            if (values.kind === 'reversal' && values.relatedId) {
              void action.run(
                {
                  type: 'reverse',
                  periodId: period.id,
                  id: values.relatedId,
                  postingDate: values.postingDate,
                  memo: values.memo,
                },
                () => setEditor(undefined),
              );
            } else {
              void action.run(
                { type: 'saveEntry', periodId: period.id, id: editor.id, values },
                () => setEditor(undefined),
              );
            }
          }}
        />
      )}
      <div>
        <ExportCsv
          period={period}
          name={opening ? 'opening-balances' : 'journal'}
          headers={[
            ...headings,
            t('account'),
            t('originalAmount'),
            t('rate'),
            t('rateSource'),
            t('transaction'),
            t('documents'),
          ]}
          rows={entries.flatMap((entry) =>
            entry.lines.map((line) => [
              entry.postingDate,
              entry.memo,
              t(`kinds.${entry.kind}`),
              t(`entryStatuses.${entry.status}`),
              line.side === 'debit' ? minor(line.amount) : 0n,
              line.side === 'credit' ? minor(line.amount) : 0n,
              entry.currency,
              line.accountId,
              line.foreign ? line.foreign.amount + ' ' + line.foreign.currency : '',
              line.foreign?.rate ?? '',
              line.foreign?.source ?? '',
              entry.transactionId ?? '',
              entry.documentIds.join(' | '),
            ]),
          )}
        />
      </div>
      <AccountingTable
        label={t(opening ? 'sections.opening-balances' : 'sections.journal')}
        headers={headings}
        empty={!entries.length}
      >
        {entries.map((row) => {
          const sum = totals(row.lines);
          return (
            <tr key={row.id}>
              <td className="whitespace-nowrap">{row.postingDate}</td>
              <td>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={selected === row.id}
                  onClick={() => setSelected(row.id)}
                  className="whitespace-normal break-words text-left text-primary"
                >
                  {row.memo}
                </Button>
              </td>
              <td>{t(`kinds.${row.kind}`)}</td>
              <td>{t(`entryStatuses.${row.status}`)}</td>
              <td className="whitespace-nowrap tabular-nums">{money(sum.debit)}</td>
              <td className="whitespace-nowrap tabular-nums">{money(sum.credit)}</td>
              <td>{row.currency}</td>
            </tr>
          );
        })}
      </AccountingTable>
      {detail && (
        <Card className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-section font-semibold">{detail.memo}</h2>
              <p className="text-sm text-muted-foreground">
                {t(`entryStatuses.${detail.status}`)} · {detail.operationDate} →{' '}
                {detail.postingDate}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setSelected(undefined)}>
              {t('hideDetails')}
            </Button>
          </div>
          <AccountingTable
            headers={[
              t('account'),
              t('side'),
              t('amount'),
              t('originalAmount'),
              t('rate'),
              t('rateSource'),
            ]}
            label={t('lines')}
          >
            {detail.lines.map((line, i) => (
              <tr key={i}>
                <td>
                  {line.accountId} ·{' '}
                  {chart?.accounts
                    .filter((a) => a.id === line.accountId)
                    .map((a) => t(`accounts.${a.name}`))}
                </td>
                <td>{t(line.side)}</td>
                <td className="whitespace-nowrap">{money(minor(line.amount))}</td>
                <td>{line.foreign ? line.foreign.amount + ' ' + line.foreign.currency : '—'}</td>
                <td>{line.foreign?.rate ?? '—'}</td>
                <td>{line.foreign?.source ?? '—'}</td>
              </tr>
            ))}
          </AccountingTable>
          {detail.transactionId && (
            <SourceLink kind="transactions" id={detail.transactionId}>
              {t('transaction')} ·{' '}
              {session.sources.transactions.find((row) => row.id === detail.transactionId)
                ?.number ?? detail.transactionId}
            </SourceLink>
          )}
          {detail.documentIds.map((id) => (
            <SourceLink key={id} kind="documents" id={id}>
              {session.sources.documents.find((row) => row.id === id)?.title ?? id}
            </SourceLink>
          ))}
          {detail.relatedId &&
            scoped
              .filter(({ id }) => id === detail.relatedId)
              .map((row) => (
                <AccountingLink
                  key={row.id}
                  to={row.kind.startsWith('opening') ? 'opening-balances' : 'journal'}
                  period={entryHref(row)}
                  query={{ record: row.id }}
                >
                  {row.memo}
                </AccountingLink>
              ))}
          <div className="flex flex-wrap gap-2">
            {writeable &&
              samePeriod &&
              (detail.status === 'draft' || detail.status === 'checked') && (
                <>
                  {detail.kind !== 'reversal' && (
                    <Button
                      variant="outline"
                      onClick={() => setEditor({ initial: detail, id: detail.id })}
                    >
                      {t('edit')}
                    </Button>
                  )}
                  {detail.status === 'draft' && (
                    <Button
                      disabled={action.busy}
                      onClick={() =>
                        void action.run({ type: 'checkEntry', id: detail.id, periodId: period.id })
                      }
                    >
                      {t('checkEntry')}
                    </Button>
                  )}
                  {detail.status === 'checked' && (
                    <Button
                      disabled={action.busy}
                      onClick={() =>
                        void action.run({ type: 'postEntry', id: detail.id, periodId: period.id })
                      }
                    >
                      {t('postEntry')}
                    </Button>
                  )}
                  <Button
                    variant="destructive"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run({ type: 'voidEntry', id: detail.id, periodId: period.id })
                    }
                  >
                    {t('voidEntry')}
                  </Button>
                </>
              )}
            {writeable && eligible && !activeRelated && (
              <>
                <Button variant="outline" onClick={() => related('reversal', detail)}>
                  {t('kinds.reversal')}
                </Button>
                <Button variant="outline" onClick={() => related('correction', detail)}>
                  {t('kinds.correction')}
                </Button>
                {detail.kind === 'primary' && (
                  <Button variant="outline" onClick={() => related('supplement', detail)}>
                    {t('kinds.supplement')}
                  </Button>
                )}
              </>
            )}
            {writeable &&
              opening &&
              canOpen &&
              detail.kind === 'opening' &&
              detail.status === 'posted' && (
                <Button variant="outline" onClick={() => related('openingAdjustment', detail)}>
                  {t('kinds.openingAdjustment')}
                </Button>
              )}
          </div>
          <details open>
            <summary className="cursor-pointer font-semibold">{t('history')}</summary>
            <AccountingAuditHistory
              events={session.state.audit.filter(
                (event) => inScope(event, period) && event.entityId === detail.id,
              )}
            />
          </details>
        </Card>
      )}
    </div>
  );
}
