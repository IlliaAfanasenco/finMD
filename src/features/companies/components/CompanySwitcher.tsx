'use client';

import { Check, ChevronsUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Popover } from '@/components/ui/Overlays';
import { Button } from '@/components/ui/Button';
import { companyInitials, type Company } from '../company.service';
import { selectCompany } from '../company-context';
import { useFinance } from '@/features/finance/use-finance';
import { useState } from 'react';

export function CompanyMark({ company }: { company: Company }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-xs font-bold text-secondary-foreground"
    >
      {companyInitials(company.name)}
    </span>
  );
}

export function CompanySwitcher() {
  const t = useTranslations('Companies');
  const { companies, company, access } = useFinance();
  const [open, setOpen] = useState(false);
  if (!company.id) return null;
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      label={t('switch')}
      trigger={
        <Button
          variant="ghost"
          title={t('selected', { name: company.name })}
          className="min-w-0 justify-start gap-2 px-1.5 sm:px-2"
        >
          <CompanyMark company={company} />
          <span className="min-w-0 max-w-36 truncate">{company.name}</span>
          <ChevronsUpDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      }
    >
      <p className="mb-2 text-xs font-semibold text-muted-foreground">{t('switch')}</p>
      <ul className="grid max-h-[45dvh] gap-1 overflow-y-auto">
        {companies.map((item) => (
          <li key={item.id}>
            <Button
              className="w-full justify-start px-2 text-left"
              variant={item.id === company.id ? 'secondary' : 'ghost'}
              aria-pressed={item.id === company.id}
              onClick={() => {
                selectCompany(item.id);
                setOpen(false);
              }}
            >
              <CompanyMark company={item} />
              <span className="min-w-0 flex-1 truncate">
                {item.name}
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {access
                    .getAccessibleRegistrations(item.id)
                    .map(({ jurisdiction }) => t(jurisdiction))
                    .join(' · ')}
                </span>
              </span>
              {item.id === company.id && <Check aria-hidden="true" />}
            </Button>
          </li>
        ))}
      </ul>
      <Link
        href="/companies"
        onClick={() => setOpen(false)}
        className="mt-2 flex min-h-11 items-center border-t border-border px-2 font-semibold text-primary"
      >
        {t('manage')}
      </Link>
    </Popover>
  );
}
