'use client';

import { cloneElement, useId, useState, type ReactElement, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { fromMinor } from '@/domain/finance/money';
import { AccountingError } from '@/domain/accounting/validation';
import { type AccountingCommand } from '@/domain/accounting/service';
import type { AccountingPeriod } from '@/domain/accounting/model';
import { Link } from '@/i18n/navigation';
import { useFinance } from '@/features/finance/use-finance';
import { AccessError } from '@/features/access-management/access-session';
import { csvText, downloadCsv } from '@/lib/csv';
import { formatMoney } from '@/lib/financial-format';
import { accountingHref, type AccountingSection } from '../navigation';
import type { AccountingSession } from '../use-accounting';

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactElement<{ id?: string }>;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 content-start gap-1.5 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </div>
  );
}

export function AccountingLink({
  to,
  period,
  query,
  children,
}: {
  to: AccountingSection;
  period?: AccountingPeriod;
  query?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Link
      className="font-medium text-primary underline-offset-4 hover:underline"
      href={accountingHref(to, {
        ...(period && { registration: period.registrationId, period: period.id }),
        ...query,
      })}
    >
      {children}
    </Link>
  );
}

export function SourceLink({
  kind,
  id,
  children,
}: {
  kind: 'documents' | 'transactions' | 'invoices';
  id: string;
  children: ReactNode;
}) {
  return (
    <Link
      className="break-all font-medium text-primary hover:underline"
      href={'/' + kind + (kind === 'documents' ? '/' : '?record=') + encodeURIComponent(id)}
    >
      {children}
    </Link>
  );
}

export function EmptyAccounting() {
  const t = useTranslations('Accounting');
  return <p className="p-3 text-sm text-muted-foreground">{t('empty')}</p>;
}

export function AccountingTable({
  headers,
  children,
  empty,
  label,
}: {
  headers: readonly string[];
  children: ReactNode;
  empty?: boolean;
  label: string;
}) {
  return (
    <div
      className="max-h-[36rem] overflow-auto rounded-lg border border-border focus-visible:outline-ring"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
        <thead className="sticky top-0 z-10 bg-muted text-muted-foreground">
          <tr>
            {headers.map((value, i) => (
              <th scope="col" key={i} className="border-b border-border px-3 py-2.5 font-semibold">
                {value}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-border [&_td]:px-3 [&_td]:py-2.5 [&_tr:last-child_td]:border-b-0 [&_tr:hover]:bg-muted/40">
          {children}
        </tbody>
      </table>
      {empty && <EmptyAccounting />}
    </div>
  );
}

export function useAccountingMoney(currency: string) {
  const locale = useLocale();
  return (units: bigint) => formatMoney(fromMinor(units), currency, locale);
}

export function ExportCsv({
  name,
  period,
  headers,
  rows,
}: {
  name: string;
  period: { registrationId: string; id: string };
  headers: readonly string[];
  rows: readonly (readonly (string | bigint)[])[];
}) {
  const t = useTranslations('Accounting');
  const finance = useFinance();
  const scope = finance.target(period.registrationId, undefined, undefined, period.id);
  if (!finance.access.can('accounting.export', scope)) return null;
  return (
    <Button
      variant="outline"
      type="button"
      onClick={() => {
        if (!finance.authorize('accounting.export', scope, 'accounting.export')) return;
        downloadCsv(
          '\uFEFF' +
            [headers, ...rows]
              .map((row) =>
                row
                  .map((cell) => (typeof cell === 'bigint' ? fromMinor(cell) : csvText(cell)))
                  .join(','),
              )
              .join('\r\n'),
          name + '.csv',
        );
      }}
    >
      <Download aria-hidden="true" />
      {t('export')}
    </Button>
  );
}

export function useAccountingAction(session: AccountingSession) {
  const [notice, setNotice] = useState<{ issue?: AccountingError['issue'] | 'denied' }>();
  const [busy, setBusy] = useState(false);
  async function run(command: AccountingCommand, success?: () => void) {
    if (busy) return;
    setBusy(true);
    setNotice(undefined);
    try {
      await session.execute(command);
      setNotice({});
      success?.();
    } catch (error) {
      setNotice({
        issue:
          error instanceof AccessError
            ? 'denied'
            : error instanceof AccountingError
              ? error.issue
              : 'storage',
      });
    } finally {
      setBusy(false);
    }
  }
  return { busy, run, notice };
}

export function ActionNotice({
  notice,
}: {
  notice: ReturnType<typeof useAccountingAction>['notice'];
}) {
  const t = useTranslations('Accounting');
  const access = useTranslations('Access');
  if (!notice) return null;
  return notice.issue ? (
    <p role="alert" className="rounded-md bg-error-surface px-3 py-2 text-sm text-error">
      {notice.issue === 'denied' ? access('denied') : t(`errors.${notice.issue}`)}
    </p>
  ) : (
    <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm">
      {t('saved')}
    </p>
  );
}

export function AccountingMetric({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: string;
}) {
  return (
    <Card className="grid content-start gap-2">
      <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
      <p className="break-words text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </Card>
  );
}
