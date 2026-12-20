'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader, SectionHeader } from '@/components/ui/Headers';
import { StatusBadge } from '@/components/ui/Badge';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { useDisplayMode } from '@/features/experience/display-mode';
import { directions, type TransactionCategory } from '@/domain/finance/model';
import { ChoiceField, choices, TextField } from '@/features/finance/components/FinanceFields';
import { RegistryDialog } from '@/features/finance/components/RegistryDialog';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { fieldText } from '@/features/finance/form-values';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';

function CategoryEditor({
  session,
  category,
  label,
  onSaved,
  trigger,
}: {
  trigger?: React.ReactElement;
  session: FinanceSession;
  category?: TransactionCategory;
  label?: string;
  onSaved: () => void;
}) {
  const t = useTranslations('Finance');
  const title = t(category ? 'edit' : 'newCategory');
  return (
    <RegistryDialog
      session={session}
      title={title}
      trigger={trigger ?? <Button variant={category ? 'ghost' : 'primary'}>{title}</Button>}
      onSaved={onSaved}
      command={(data) => ({
        entity: 'categories',
        value: {
          id: category?.id ?? crypto.randomUUID(),
          companyId: session.company.id,
          name: fieldText(data, 'name'),
          direction: category?.direction ?? fieldText(data, 'direction'),
          archived: category?.archived ?? false,
        },
      })}
    >
      <TextField name="name" label={t('name')} required defaultValue={label} />
      {!category && (
        <ChoiceField name="direction" label={t('direction')} options={choices(directions, t)} />
      )}
    </RegistryDialog>
  );
}

export function CategoriesPage() {
  const session = useFinance();
  const t = useTranslations('Finance');
  const labels = useFinanceLabels();
  const lite = useDisplayMode() === 'Lite';
  const [shown, setShown] = useState<(typeof directions)[number]>('expense');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  if (!session.ready) return <LoadingState label={t('loading')} />;
  const markSaved = () => {
    setError('');
    setNotice(t('saved'));
  };
  return (
    <div className="grid gap-4">
      <PageHeader
        title={t('financialCategories')}
        description={session.company.name}
        actions={<CategoryEditor session={session} onSaved={markSaved} />}
      />
      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}
      {error && <FormError>{error}</FormError>}
      {lite && (
        <ChoiceBar
          label={t('direction')}
          value={shown}
          options={directions.map((value) => ({ value, label: t(value) }))}
          onValueChange={setShown}
        />
      )}
      <div className={lite ? 'grid min-w-0 gap-4' : 'grid min-w-0 gap-4 xl:grid-cols-2'}>
        {directions
          .filter((direction) => !lite || direction === shown)
          .map((direction) => {
            const categories = session.workspace.state.categories.filter(
              (item) => item.direction === direction,
            );
            return (
              <Card key={direction} className="grid min-w-0 content-start gap-2">
                <SectionHeader
                  title={t(direction === 'income' ? 'incomeCategories' : 'expenseCategories')}
                />
                {!categories.length && <EmptyState title={t('empty')} />}
                <ul className="divide-y divide-border">
                  {categories.map((category) => {
                    const label = labels.category(category.id, category.name);
                    return (
                      <li
                        key={category.id}
                        className={
                          'flex items-center justify-between gap-2 text-sm ' +
                          (lite ? 'py-1' : 'flex-wrap py-2')
                        }
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          {lite ? (
                            // The name itself opens the editor, so each category takes one line.
                            <CategoryEditor
                              category={category}
                              session={session}
                              label={label}
                              onSaved={markSaved}
                              trigger={
                                <button
                                  type="button"
                                  aria-label={t('edit') + ': ' + label}
                                  className="min-h-11 flex-1 text-start font-semibold wrap-anywhere"
                                >
                                  {label}
                                </button>
                              }
                            />
                          ) : (
                            <span className="wrap-anywhere">{label}</span>
                          )}
                          {category.archived && <StatusBadge>{t('archived')}</StatusBadge>}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {!lite && (
                            <CategoryEditor
                              category={category}
                              session={session}
                              label={label}
                              onSaved={markSaved}
                            />
                          )}
                          <Button
                            variant="ghost"
                            size={lite ? 'sm' : undefined}
                            onClick={async () => {
                              const result = await session.save({
                                entity: 'categories',
                                value: { ...category, name: label, archived: !category.archived },
                              });
                              if (result)
                                setError(t(result === 'duplicate' ? 'duplicateNumber' : result));
                              else markSaved();
                            }}
                          >
                            {t(category.archived ? 'restore' : 'archive')}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}
      </div>
    </div>
  );
}
