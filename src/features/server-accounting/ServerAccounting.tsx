'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import type { Permission } from '@/domain/access/permissions';
import { useLoad } from '@/features/server-workspace/api';
import { Pending } from '@/features/server-workspace/components/Messages';
import type { Scope } from '@/features/server-workspace/types';
import type { CompanySummary, RegistrationSummary } from '@/server/access/service';
import { Chart } from './Chart';
import { Journal } from './Journal';
import { Periods } from './Periods';
import { Reports } from './Reports';
import type { Ctx } from './shared';

export const sections = ['chart', 'periods', 'journal', 'trial-balance', 'ledger'] as const;
export type Section = (typeof sections)[number];

// Pro bookkeeping of a signed-in person. Every figure comes from the server ledger.
export function ServerAccounting({ section }: { section: Section | 'overview' }) {
  const t = useTranslations('ServerAccounting');
  const locale = useLocale();
  const expired = () => window.location.replace('/' + locale + '/auth/sign-in');
  const [tab, setTab] = useState<Section>(section === 'overview' ? 'journal' : section);
  const [companyId, setCompany] = useState<string>();
  const [registrationId, setRegistration] = useState<string>();
  const companies = useLoad<{ companies: CompanySummary[] }>('/api/access/companies', expired);
  const company =
    companies.data?.companies.find((row) => row.id === companyId) ?? companies.data?.companies[0];
  const registrations = useLoad<{ registrations: RegistrationSummary[] }>(
    company ? `/api/access/companies/${company.id}/registrations` : undefined,
    expired,
  );
  const registration =
    registrations.data?.registrations.find((row) => row.id === registrationId) ??
    registrations.data?.registrations[0];
  const scope: Scope | undefined =
    company && registration
      ? {
          companyId: company.id,
          registrationId: registration.id,
          jurisdiction: registration.jurisdiction,
        }
      : undefined;
  const permissions = useLoad<{ permissions: Permission[] }>(
    scope
      ? `/api/access/companies/${scope.companyId}/registrations/${scope.registrationId}/permissions?jurisdiction=${scope.jurisdiction}`
      : undefined,
    expired,
  );

  if (!companies.data) return <Pending error={companies.error} retry={companies.reload} />;
  if (!company) return <p role="status">{t('noCompany')}</p>;
  const names = (row: RegistrationSummary) => row.name || row.jurisdiction;
  const picker = (
    <div className="flex flex-wrap items-end gap-3">
      {companies.data.companies.length > 1 && (
        <label className="grid gap-1 text-sm font-medium">
          {t('company')}
          <Select
            value={company.id}
            onChange={(event) => {
              setCompany(event.target.value);
              setRegistration(undefined);
            }}
          >
            {companies.data.companies.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </Select>
        </label>
      )}
      {(registrations.data?.registrations.length ?? 0) > 1 && registration && (
        <label className="grid gap-1 text-sm font-medium">
          {t('registration')}
          <Select value={registration.id} onChange={(event) => setRegistration(event.target.value)}>
            {registrations.data?.registrations.map((row) => (
              <option key={row.id} value={row.id}>
                {names(row) + ' · ' + row.baseCurrency}
              </option>
            ))}
          </Select>
        </label>
      )}
    </div>
  );
  let body;
  if (!registrations.data)
    body = <Pending error={registrations.error} retry={registrations.reload} />;
  else if (!scope || !registration) body = <p role="status">{t('noRegistration')}</p>;
  else if (!permissions.data)
    body = <Pending error={permissions.error} retry={permissions.reload} />;
  else if (!permissions.data.permissions.includes('accounting.read'))
    body = <p role="status">{t('noAccess')}</p>;
  else {
    const granted = permissions.data.permissions;
    const ctx: Ctx = {
      scope,
      currency: registration.baseCurrency,
      can: (permission) => granted.includes(permission),
      onExpired: expired,
    };
    body = (
      <>
        <ChoiceBar
          label={t('sections')}
          value={tab}
          options={sections.map((value) => ({ value, label: t(`tabs.${value}`) }))}
          onValueChange={setTab}
        />
        {/* The key keeps one registration's data from showing under another. */}
        <div key={scope.registrationId + tab}>
          {tab === 'chart' && <Chart ctx={ctx} />}
          {tab === 'periods' && <Periods ctx={ctx} />}
          {tab === 'journal' && <Journal ctx={ctx} />}
          {(tab === 'trial-balance' || tab === 'ledger') && <Reports ctx={ctx} mode={tab} />}
        </div>
      </>
    );
  }
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-sm text-muted-foreground">{t('hint')}</p>
      {picker}
      {body}
    </div>
  );
}
