'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Input, Select } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useLoad } from '@/features/server-workspace/api';
import { Pending } from '@/features/server-workspace/components/Messages';
import { accountTypes, type Account } from '@/server/finance/accounting-contracts';
import { accountingUrl, cell, tableClass, useCommand, type Ctx } from './shared';

export function Chart({ ctx }: { ctx: Ctx }) {
  const t = useTranslations('ServerAccounting');
  const list = useLoad<{ items: Account[] }>(accountingUrl(ctx.scope, 'accounts'), ctx.onExpired);
  const [form, setForm] = useState(false);
  const toggle = useCommand(ctx, list.reload);
  if (!list.data) return <Pending error={list.error} retry={list.reload} />;
  const writable = ctx.can('accounting.create');
  return (
    <div className="grid gap-4">
      {writable && (
        <div>
          <Button onClick={() => setForm((open) => !open)} aria-expanded={form}>
            {t('chart.add')}
          </Button>
        </div>
      )}
      {form && (
        <AccountForm
          ctx={ctx}
          groups={list.data.items.filter((row) => !row.posting && row.active)}
          onSaved={() => {
            setForm(false);
            list.reload();
          }}
        />
      )}
      <Card className="overflow-x-auto">
        {list.data.items.length === 0 ? (
          <EmptyState title={t('chart.empty')} description={t('chart.emptyHint')} />
        ) : (
          <table className={tableClass}>
            <caption className="sr-only">{t('tabs.chart')}</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={cell}>
                  {t('chart.code')}
                </th>
                <th scope="col" className={cell}>
                  {t('chart.name')}
                </th>
                <th scope="col" className={cell}>
                  {t('chart.type')}
                </th>
                <th scope="col" className={cell}>
                  {t('chart.status')}
                </th>
                {writable && (
                  <th scope="col" className={cell}>
                    <span className="sr-only">{t('chart.actions')}</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className={cell + ' font-mono'}>{row.code}</td>
                  <td className={cell + (row.parentId ? ' pl-6' : '')}>
                    {row.name}
                    {!row.posting && (
                      <span className="ml-2 text-muted-foreground">({t('chart.group')})</span>
                    )}
                  </td>
                  <td className={cell}>{t(`types.${row.type}`)}</td>
                  <td className={cell}>
                    <Badge tone={row.active ? 'success' : 'neutral'}>
                      {row.active ? t('chart.active') : t('chart.inactive')}
                    </Badge>
                  </td>
                  {writable && (
                    <td className={cell}>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={toggle.saving}
                        onClick={() =>
                          void toggle.send('accounts/' + row.id, {
                            data: { name: row.name, active: !row.active },
                          })
                        }
                      >
                        {row.active ? t('chart.deactivate') : t('chart.activate')}
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {toggle.error && <FormError>{toggle.error}</FormError>}
      </Card>
    </div>
  );
}

function AccountForm({
  ctx,
  groups,
  onSaved,
}: {
  ctx: Ctx;
  groups: Account[];
  onSaved: () => void;
}) {
  const t = useTranslations('ServerAccounting');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<(typeof accountTypes)[number]>('asset');
  const [posting, setPosting] = useState(true);
  const [parentId, setParent] = useState('');
  const [problem, setProblem] = useState(false);
  const save = useCommand(ctx, onSaved);
  const parents = groups.filter((row) => row.type === type);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!code.trim() || !name.trim()) return setProblem(true);
    setProblem(false);
    void save.send('accounts', {
      data: {
        code: code.trim(),
        name: name.trim(),
        type,
        posting,
        ...(parentId && parents.some((row) => row.id === parentId) ? { parentId } : {}),
      },
    });
  }
  return (
    <Card>
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <FormField
          id="acc-code"
          label={t('chart.code')}
          error={problem && !code.trim() ? t('required') : undefined}
        >
          {(field) => (
            <Input
              {...field}
              maxLength={20}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          id="acc-name"
          label={t('chart.name')}
          error={problem && !name.trim() ? t('required') : undefined}
        >
          {(field) => (
            <Input
              {...field}
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </FormField>
        <FormField id="acc-type" label={t('chart.type')}>
          {(field) => (
            <Select
              {...field}
              value={type}
              onChange={(event) => {
                setType(event.target.value as typeof type);
                setParent('');
              }}
            >
              {accountTypes.map((value) => (
                <option key={value} value={value}>
                  {t(`types.${value}`)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField id="acc-parent" label={t('chart.parent')}>
          {(field) => (
            <Select {...field} value={parentId} onChange={(event) => setParent(event.target.value)}>
              <option value="">{t('chart.noParent')}</option>
              {parents.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.code + ' ' + row.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={posting}
            onChange={(event) => setPosting(event.target.checked)}
          />
          {t('chart.postingHint')}
        </label>
        {save.error && <FormError>{save.error}</FormError>}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={save.saving}>
            {t('chart.save')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
