'use client';

import { useEffect, useRef, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Button } from '@/components/ui/Button';
import type { FinancialTransaction } from '@/domain/finance/model';
import { minor } from '@/domain/finance/money';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { accountBalances } from '@/features/finance/finance-data';
import type { FinanceSession } from '@/features/finance/use-finance';
import { Link } from '@/i18n/navigation';
import type { EntryKind } from '../lite-operations';
import { LiteOperationForm, type EntryDefaults } from './LiteOperationForm';

export function LiteOperationEntry({
  session,
  kind,
  registrationId,
  preset,
  onDirty,
  onBack,
  onDone,
}: {
  session: FinanceSession;
  kind: EntryKind;
  registrationId?: string;
  preset?: EntryDefaults;
  onDirty: (dirty: boolean) => void;
  onBack?: () => void;
  onDone: () => void;
}) {
  const [defaults, setDefaults] = useState<EntryDefaults>({ registrationId, ...preset });
  const [saved, setSaved] = useState<FinancialTransaction>();
  if (!saved)
    return (
      <LiteOperationForm
        session={session}
        kind={kind}
        defaults={defaults}
        onDirty={onDirty}
        onBack={onBack}
        onSaved={setSaved}
      />
    );
  return (
    <Saved
      session={session}
      row={saved}
      onDone={onDone}
      onAnother={() => {
        setDefaults({
          registrationId: saved.registrationId,
          accountId: saved.accountId,
          date: saved.date,
        });
        setSaved(undefined);
      }}
    />
  );
}

function Saved({
  session,
  row,
  onAnother,
  onDone,
}: {
  session: FinanceSession;
  row: FinancialTransaction;
  onAnother: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('LiteOperations');
  const labels = useFinanceLabels();
  const { money, date } = useFinanceFormat();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const kind = row.direction;
  const { workspace, today } = session;
  const account = workspace.state.accounts.find(({ id }) => id === row.accountId);
  const balance = accountBalances(workspace, today).get(row.accountId);
  return (
    <div className="grid gap-4">
      <div role="status" className="grid justify-items-center gap-2 py-2 text-center">
        <CircleCheck aria-hidden="true" className="size-12 text-success" />
        <h3 ref={heading} tabIndex={-1} className="text-section font-semibold outline-none">
          {t(row.status === 'posted' ? `saved.${kind}` : 'saved.pending')}
        </h3>
        <p className="text-3xl font-bold tabular-nums">{money(minor(row.amount), row.currency)}</p>
        <p className="text-sm text-muted-foreground">
          {row.description} · {date(row.date)}
        </p>
        {row.status === 'posted' && balance !== undefined && (
          <p className="text-sm">
            {t('saved.balance', {
              account: labels.account(row.accountId, account?.name),
              amount: money(balance, row.currency),
            })}
          </p>
        )}
      </div>
      <Button size="lg" onClick={onDone}>
        {t('done')}
      </Button>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" onClick={onAnother}>
          {t(`another.${kind}`)}
        </Button>
        <Link
          href={(kind === 'income' ? '/income' : '/expenses') + '?record=' + row.id}
          onClick={onDone}
          className="flex min-h-11 items-center justify-center rounded-md border border-input px-4 text-sm font-semibold hover:bg-muted"
        >
          {t('view')}
        </Link>
      </div>
    </div>
  );
}
