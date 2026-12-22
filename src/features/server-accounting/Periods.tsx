'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Input } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useLoad } from '@/features/server-workspace/api';
import { Pending } from '@/features/server-workspace/components/Messages';
import type { Period } from '@/server/finance/accounting-contracts';
import { accountingUrl, cell, tableClass, useCommand, type Ctx } from './shared';

export function Periods({ ctx }: { ctx: Ctx }) {
  const t = useTranslations('ServerAccounting');
  const { date } = useFinanceFormat();
  const list = useLoad<{ items: Period[] }>(accountingUrl(ctx.scope, 'periods'), ctx.onExpired);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [problem, setProblem] = useState(false);
  const create = useCommand(ctx, () => {
    setStart('');
    setEnd('');
    list.reload();
  });
  const change = useCommand(ctx, list.reload);
  if (!list.data) return <Pending error={list.error} retry={list.reload} />;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!start || !end || start > end) return setProblem(true);
    setProblem(false);
    void create.send('periods', { data: { start, end } });
  }
  return (
    <div className="grid gap-4">
      {ctx.can('accounting.post') && (
        <Card>
          <form noValidate className="grid gap-4 sm:grid-cols-3 sm:items-end" onSubmit={submit}>
            <FormField id="period-start" label={t('periods.start')}>
              {(field) => (
                <Input
                  {...field}
                  type="date"
                  value={start}
                  onChange={(event) => setStart(event.target.value)}
                />
              )}
            </FormField>
            <FormField
              id="period-end"
              label={t('periods.end')}
              error={problem ? t('periods.invalid') : undefined}
            >
              {(field) => (
                <Input
                  {...field}
                  type="date"
                  min={start}
                  value={end}
                  onChange={(event) => setEnd(event.target.value)}
                />
              )}
            </FormField>
            <Button type="submit" disabled={create.saving}>
              {t('periods.add')}
            </Button>
          </form>
          {create.error && <FormError>{create.error}</FormError>}
        </Card>
      )}
      <Card className="overflow-x-auto">
        {list.data.items.length === 0 ? (
          <EmptyState title={t('periods.empty')} description={t('periods.emptyHint')} />
        ) : (
          <table className={tableClass}>
            <caption className="sr-only">{t('tabs.periods')}</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={cell}>
                  {t('periods.start')}
                </th>
                <th scope="col" className={cell}>
                  {t('periods.end')}
                </th>
                <th scope="col" className={cell}>
                  {t('periods.status')}
                </th>
                <th scope="col" className={cell}>
                  <span className="sr-only">{t('chart.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((row) => {
                const closing = row.status === 'open';
                const allowed = ctx.can(closing ? 'accounting.post' : 'accounting.reverse');
                return (
                  <tr key={row.id} className="border-b border-border last:border-0">
                    <td className={cell}>{date(row.start)}</td>
                    <td className={cell}>{date(row.end)}</td>
                    <td className={cell}>
                      <Badge tone={closing ? 'success' : 'neutral'}>
                        {t(`periods.${row.status}`)}
                      </Badge>
                    </td>
                    <td className={cell}>
                      {allowed && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={change.saving}
                          onClick={() =>
                            void change.send(`periods/${row.id}/${closing ? 'close' : 'reopen'}`, {
                              expectedVersion: row.version,
                            })
                          }
                        >
                          {closing ? t('periods.close') : t('periods.reopen')}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {change.error && <FormError>{change.error}</FormError>}
      </Card>
      <p className="text-sm text-muted-foreground">{t('periods.closeHint')}</p>
    </div>
  );
}
