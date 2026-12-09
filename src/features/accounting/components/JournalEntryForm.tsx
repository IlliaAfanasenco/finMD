'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CurrencyInput, DatePicker, Input, Select } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { chartVersion } from '@/domain/accounting/chart';
import type { AccountingPeriod, EntryInput, JournalEntryLine } from '@/domain/accounting/model';
import { totals } from '@/domain/accounting/registers';
import { moneyInput, type Currency } from '@/domain/finance/model';
import type { AccountingSession } from '../use-accounting';
import { Field, useAccountingMoney } from './common';

const newLine = (side: JournalEntryLine['side']): JournalEntryLine => ({
  accountId: '',
  side,
  amount: '',
});

export function blankEntry(period: AccountingPeriod, today: string): EntryInput {
  const date = today < period.start || today > period.end ? period.start : today;
  return {
    kind: 'manual',
    memo: '',
    postingDate: date,
    operationDate: date,
    documentIds: [],
    lines: [newLine('debit'), newLine('credit')],
  };
}

type Line = JournalEntryLine & { key: number };
export function JournalEntryForm({
  initial,
  documents,
  period,
  busy,
  onSave,
  onCancel,
}: {
  initial: EntryInput;
  documents: AccountingSession['sources']['documents'];
  period: AccountingPeriod;
  busy: boolean;
  onSave: (values: EntryInput) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('Accounting');
  const money = useAccountingMoney(period.currency);
  const [values, setValues] = useState(initial);
  const [lines, setLines] = useState(() => initial.lines.map((line, key) => ({ ...line, key })));
  const [nextKey, setNextKey] = useState(initial.lines.length);
  const chart = chartVersion(period);
  const opening = initial.kind === 'opening' || initial.kind === 'openingAdjustment';
  const reversal = initial.kind === 'reversal';
  const accounts =
    chart?.accounts.filter(
      (account) =>
        account.posting &&
        account.active &&
        (!opening || ['asset', 'liability', 'equity'].includes(account.type)),
    ) ?? [];
  const sum = totals(
    lines
      .map((line) => ({ ...line, amount: line.amount.replace(',', '.') }))
      .filter((line) => moneyInput.safeParse(line.amount).success),
  );
  const otherCurrency: Currency = period.currency === 'MDL' ? 'PRB' : 'MDL';
  function changeLine(key: number, patch: Partial<Line>) {
    setLines((previous) =>
      previous.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }
  return (
    <Card>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({
            ...values,
            lines: lines.map(({ accountId, side, amount, foreign }) => ({
              accountId,
              side,
              amount: amount.replace(',', '.'),
              foreign: foreign && {
                ...foreign,
                amount: foreign.amount.replace(',', '.'),
                rate: foreign.rate.replace(',', '.'),
              },
            })),
          });
        }}
      >
        <h2 className="text-section font-semibold">{t(`kinds.${initial.kind}`)}</h2>
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label={t('memo')}>
              <Input
                required
                maxLength={200}
                value={values.memo}
                onChange={(e) => setValues({ ...values, memo: e.target.value })}
              />
            </Field>
            <Field label={t('operationDate')}>
              <DatePicker
                required
                readOnly={opening || Boolean(initial.transactionId) || reversal}
                value={values.operationDate}
                onChange={(e) => setValues({ ...values, operationDate: e.target.value })}
              />
            </Field>
            <Field label={t('postingDate')}>
              <DatePicker
                required
                readOnly={opening}
                min={period.start}
                max={period.end}
                value={values.postingDate}
                onChange={(e) => setValues({ ...values, postingDate: e.target.value })}
              />
            </Field>
          </div>
          {!reversal && (
            <>
              <fieldset className="grid min-w-0 gap-2">
                <legend className="mb-2 text-sm font-semibold">{t('lines')}</legend>
                {lines.map((line, index) => (
                  <div
                    key={line.key}
                    className="grid min-w-0 gap-2 rounded-md border border-border p-3"
                  >
                    <div className="grid min-w-0 items-end gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                      <Field label={t('account')}>
                        <Select
                          required
                          aria-label={t('rowAccount', { index: index + 1 })}
                          value={line.accountId}
                          onChange={(e) => changeLine(line.key, { accountId: e.target.value })}
                        >
                          <option value="">{t('select')}</option>
                          {accounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.code} · {t(`accounts.${account.name}`)}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label={t('side')}>
                        <Select
                          aria-label={t('rowSide', { index: index + 1 })}
                          value={line.side}
                          onChange={(e) =>
                            changeLine(line.key, {
                              side: e.target.value === 'debit' ? 'debit' : 'credit',
                            })
                          }
                        >
                          <option value="debit">{t('debit')}</option>
                          <option value="credit">{t('credit')}</option>
                        </Select>
                      </Field>
                      <Field label={t('amount')}>
                        <CurrencyInput
                          required
                          currency={period.currency}
                          aria-label={t('rowAmount', { index: index + 1 })}
                          value={line.amount}
                          onChange={(e) => changeLine(line.key, { amount: e.target.value })}
                        />
                      </Field>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={lines.length <= 2}
                        onClick={() => setLines(lines.filter(({ key }) => key !== line.key))}
                      >
                        {t('removeLine')}
                      </Button>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={Boolean(line.foreign)}
                        onChange={(e) =>
                          changeLine(line.key, {
                            foreign: e.target.checked
                              ? { currency: otherCurrency, amount: '', rate: '', source: '' }
                              : undefined,
                          })
                        }
                      />
                      {t('foreign')}
                    </label>
                    {line.foreign && (
                      <div className="grid gap-2 md:grid-cols-3">
                        <Field label={t('originalAmount')}>
                          <CurrencyInput
                            required
                            currency={line.foreign.currency}
                            value={line.foreign.amount}
                            onChange={(e) => {
                              if (line.foreign)
                                changeLine(line.key, {
                                  foreign: { ...line.foreign, amount: e.target.value },
                                });
                            }}
                          />
                        </Field>
                        <Field label={t('rate')}>
                          <Input
                            required
                            inputMode="decimal"
                            value={line.foreign.rate}
                            onChange={(e) => {
                              if (line.foreign)
                                changeLine(line.key, {
                                  foreign: { ...line.foreign, rate: e.target.value },
                                });
                            }}
                          />
                        </Field>
                        <Field label={t('rateSource')}>
                          <Input
                            required
                            maxLength={200}
                            value={line.foreign.source}
                            onChange={(e) => {
                              if (line.foreign)
                                changeLine(line.key, {
                                  foreign: { ...line.foreign, source: e.target.value },
                                });
                            }}
                          />
                        </Field>
                      </div>
                    )}
                  </div>
                ))}
              </fieldset>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  disabled={lines.length >= 100}
                  onClick={() => {
                    setLines([...lines, { ...newLine('debit'), key: nextKey }]);
                    setNextKey(nextKey + 1);
                  }}
                >
                  {t('addLine')}
                </Button>
                <p className="text-sm tabular-nums">
                  {t('debit')} <strong>{money(sum.debit)}</strong> · {t('credit')}{' '}
                  <strong>{money(sum.credit)}</strong>
                </p>
              </div>
              <fieldset className="grid max-h-40 min-w-0 gap-2 overflow-auto text-sm">
                <legend className="mb-2 font-semibold">{t('documents')}</legend>
                {!documents.length && <span className="text-muted-foreground">{t('empty')}</span>}
                {documents.map((doc) => (
                  <label key={doc.id} className="flex items-start gap-2 break-all">
                    <input
                      type="checkbox"
                      checked={values.documentIds.includes(doc.id)}
                      className="mt-1"
                      onChange={(e) =>
                        setValues({
                          ...values,
                          documentIds: e.target.checked
                            ? [...values.documentIds, doc.id]
                            : values.documentIds.filter((id) => id !== doc.id),
                        })
                      }
                    />
                    {doc.title}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('saveDraft')}</Button>
            <Button variant="outline" onClick={onCancel}>
              {t('cancel')}
            </Button>
          </div>
        </fieldset>
      </form>
    </Card>
  );
}
