import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceField } from '@/features/finance/components/FinanceFields';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { fieldText } from '@/features/finance/form-values';
import { Link } from '@/i18n/navigation';
import type { BusinessDocument } from '../model';
import type { documentRelations } from '../financial-links';

export type LinkChange = { entity: 'transactions' | 'invoices'; id: string; attach: boolean };

export function LinkedTransactionsPanel({
  document,
  relations,
  busy,
  onLink,
  onDraft,
}: {
  document: BusinessDocument;
  relations: ReturnType<typeof documentRelations>;
  busy: boolean;
  onLink: (change: LinkChange) => void;
  onDraft: (direction: 'income' | 'expense', accountId: string) => void;
}) {
  const t = useTranslations('Documents');
  const f = useTranslations('Finance');
  const labels = useFinanceLabels();
  const entities = ['transactions', 'invoices'] as const;
  const hasTransaction = relations.transactions.some(
    (row) => row.status !== 'cancelled' && row.documentIds.includes(document.id),
  );
  const allowDraft = document.status === 'processed' && !document.archived && !hasTransaction;
  return (
    <Card className="grid min-w-0 gap-4">
      <h2 className="font-semibold">{t('links')}</h2>
      {entities.map((entity) => {
        const linked = relations[entity].filter(({ documentIds }) =>
          documentIds.includes(document.id),
        );
        const available = relations[entity].filter(
          (row) =>
            !row.documentIds.includes(document.id) &&
            ('status' in row ? row.status !== 'cancelled' : row.state !== 'cancelled'),
        );
        return (
          <section
            key={entity}
            className="grid min-w-0 gap-2 border-b border-border pb-3 last:border-0"
          >
            <h3 className="text-sm font-semibold">{t(entity)}</h3>
            {!linked.length && <p className="text-sm text-muted-foreground">{t('noLinks')}</p>}
            {linked.map((row) => (
              <div
                key={row.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm"
              >
                <Link
                  className="min-w-0 break-all text-primary hover:underline"
                  href={'/' + entity + '?record=' + encodeURIComponent(row.id)}
                >
                  {row.number}
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy || document.archived}
                  onClick={() => onLink({ entity, id: row.id, attach: false })}
                >
                  {t('unlink')}
                </Button>
              </div>
            ))}
            {!document.archived && available.length > 0 && (
              <form
                className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  onLink({ entity, id: fieldText(data, 'link'), attach: true });
                }}
              >
                <ChoiceField
                  name="link"
                  label={t(entity === 'transactions' ? 'chooseTransaction' : 'chooseInvoice')}
                  required
                  blank={f('none')}
                  options={available.map((row) => ({ value: row.id, label: row.number }))}
                />
                <Button type="submit" variant="outline" disabled={busy}>
                  {t('link')}
                </Button>
              </form>
            )}
          </section>
        );
      })}
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">{t('createDraft')}</h3>
        {!document.archived && !hasTransaction && document.status !== 'processed' && (
          <p className="text-sm text-muted-foreground">{t('confirmBeforeDraft')}</p>
        )}
        {allowDraft &&
          (relations.accounts.length ? (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const direction = fieldText(data, 'direction') === 'income' ? 'income' : 'expense';
                onDraft(direction, fieldText(data, 'account'));
              }}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <ChoiceField
                  name="direction"
                  label={f('direction')}
                  defaultValue="expense"
                  options={[
                    { value: 'expense', label: f('expense') },
                    { value: 'income', label: f('income') },
                  ]}
                />
                <ChoiceField
                  name="account"
                  label={f('accountId')}
                  required
                  blank={f('none')}
                  options={relations.accounts.map((row) => ({
                    value: row.id,
                    label: labels.account(row.id, row.name) + ' · ' + row.currency,
                  }))}
                />
              </div>
              <Button type="submit" className="w-fit" disabled={busy}>
                {t('createDraft')}
              </Button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">{t('noAccounts')}</p>
          ))}
      </section>
    </Card>
  );
}
