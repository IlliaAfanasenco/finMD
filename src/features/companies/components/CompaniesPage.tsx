'use client';

import { useFinance } from '@/features/finance/use-finance';
import { useId, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { Input, Select } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { CompanyMark } from './CompanySwitcher';
import { saveCompany, selectCompany, useCompanies } from '../company-context';
import { createCompany, industries, jurisdictions, legalForms } from '../company.service';

export function CompaniesPage() {
  const t = useTranslations('Companies');
  const shell = useTranslations('Shell');
  const { companies, company } = useCompanies();
  const session = useFinance();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<'invalid' | 'duplicate'>();
  const id = useId();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = createCompany(new FormData(event.currentTarget), companies, crypto.randomUUID());
    if (result.error) {
      setError(result.error);
      return;
    }
    if (!saveCompany(result.company, session.access.userId, company.id)) {
      setError('invalid');
      return;
    }
    setOpen(false);
  }
  return (
    <div className="grid gap-5">
      <PageHeader
        title={t('manage')}
        description={t('description')}
        actions={
          session.access
            .resolveAccessScope(session.target())
            .some((row) => row.roleId === 'owner') && (
            <Dialog
              responsive
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                setError(undefined);
              }}
              title={t('add')}
              description={t('formDescription')}
              closeLabel={shell('close')}
              trigger={
                <Button>
                  <Plus aria-hidden="true" />
                  {t('add')}
                </Button>
              }
            >
              <form onSubmit={submit} className="grid gap-4">
                <FormField id={id + '-name'} label={t('name')}>
                  {(field) => <Input {...field} name="name" required maxLength={80} />}
                </FormField>
                {(
                  [
                    { name: 'jurisdiction', options: jurisdictions },
                    { name: 'industry', options: industries },
                    { name: 'legalForm', options: legalForms },
                  ] as const
                ).map(({ name, options }) => (
                  <FormField key={name} id={id + name} label={t(name)}>
                    {(field) => (
                      <Select {...field} name={name}>
                        {options.map((option) => (
                          <option key={option} value={option}>
                            {t(option)}
                          </option>
                        ))}
                      </Select>
                    )}
                  </FormField>
                ))}
                {error && <FormError>{t(error)}</FormError>}
                <Button type="submit">{t('add')}</Button>
              </form>
            </Dialog>
          )
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {companies.map((item) => (
          <Card key={item.id} className="grid content-start gap-4">
            <div className="flex items-start gap-3">
              <CompanyMark company={item} />
              <h2 className="min-w-0 break-words font-semibold">{item.name}</h2>
            </div>
            <dl className="grid gap-2 text-sm">
              {session.access.getAccessibleRegistrations(item.id).map((registration) => (
                <div key={registration.id} className="flex flex-wrap justify-between gap-x-2">
                  <dt className="text-muted-foreground">{t('jurisdiction')}</dt>
                  <dd>
                    {registration.name || t(registration.jurisdiction)} ·{' '}
                    {t(registration.jurisdiction === 'pmr' ? 'prb' : 'mdl')}
                  </dd>
                </div>
              ))}
              {(
                [
                  { label: 'industry', value: item.industry },
                  { label: 'legalForm', value: item.legalForm },
                  { label: 'status', value: item.status },
                ] as const
              ).map(({ label, value }) => (
                <div key={label} className="flex flex-wrap justify-between gap-x-2">
                  <dt className="text-muted-foreground">{t(label)}</dt>
                  <dd>{t(value)}</dd>
                </div>
              ))}
            </dl>
            {item.id === company.id ? (
              <div role="status">
                <Badge>{t('current')}</Badge>
              </div>
            ) : (
              <Button variant="outline" onClick={() => selectCompany(item.id)}>
                {t('activate')}
              </Button>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
