import { ArrowRight, Wallet } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { Link } from '@/i18n/navigation';
import type { LiteHome } from '../lite-home';

const visibleAccounts = 3;

export function LiteMoney({ home }: { home: LiteHome }) {
  const t = useTranslations('LiteHome');
  const labels = useFinanceLabels();
  const { money } = useFinanceFormat();
  const count = home.accounts.length;
  const linkLabel = !home.hasAccount
    ? t('addAccount')
    : count > visibleAccounts
      ? t('allAccounts', { count })
      : t('accounts');
  return (
    <section
      aria-labelledby="lite-money"
      className="grid min-w-0 gap-3 rounded-xl bg-primary p-5 text-primary-foreground sm:p-6"
    >
      <h2 id="lite-money" className="flex items-center gap-2 font-semibold">
        <Wallet aria-hidden="true" className="size-5 shrink-0" />
        {t('money')}
      </h2>
      {home.hasAccount ? (
        <>
          <p className="wrap-anywhere text-3xl leading-tight font-bold tracking-tight tabular-nums sm:text-4xl">
            {money(home.cash, home.currency)}
          </p>
          <dl className="grid gap-2 border-t border-current/25 pt-3 text-sm">
            {home.accounts.slice(0, visibleAccounts).map(({ key, name, balance }) => (
              <div key={key} className="flex flex-wrap justify-between gap-x-4">
                <dt className="min-w-0 break-words">{labels.account(key, name)}</dt>
                <dd className="font-semibold tabular-nums">{money(balance, home.currency)}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="max-w-prose text-sm leading-relaxed">{t('noAccount')}</p>
      )}
      <Link
        href="/banking"
        className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-sm text-sm font-semibold underline underline-offset-4"
      >
        {linkLabel}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </section>
  );
}
