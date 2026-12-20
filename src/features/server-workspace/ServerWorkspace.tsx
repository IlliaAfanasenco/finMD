'use client';

import { useCallback, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import { LocaleSwitcher } from '@/components/navigation/LocaleSwitcher';
import { ThemeSwitcher } from '@/components/navigation/ThemeSwitcher';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { Dialog } from '@/components/ui/Overlays';
import type { Permission } from '@/domain/access/permissions';
import { cn } from '@/lib/utils';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import type { CompanySummary, RegistrationSummary } from '@/server/access/service';
import type { AccountView } from '@/server/auth/policy';
import { sendJson, useLoad } from './api';
import type { Context, Scope } from './types';
import { Directories } from './components/Directories';
import { EntryDetails } from './components/EntryDetails';
import { EntryForm } from './components/EntryForm';
import { Home } from './components/Home';
import { Pending } from './components/Messages';
import { Onboarding } from './components/Onboarding';
import { Operations } from './components/Operations';

const sections = ['home', 'operations', 'accounts', 'counterparties', 'categories'] as const;
export type Section = (typeof sections)[number];
export type Selection = { company?: string; registration?: string; section?: string };
type Panel = { mode: 'new'; type: 'income' | 'expense' } | { mode: 'view'; id: string };
type Account = Pick<AccountView, 'name' | 'email' | 'language' | 'displayMode'>;

export function ServerWorkspace({ account, initial }: { account: Account; initial: Selection }) {
  const t = useTranslations('ServerApp');
  const locale = useLocale();
  const signIn = useCallback(
    () => window.location.replace('/' + locale + '/auth/sign-in'),
    [locale],
  );
  const companies = useLoad<{ companies: CompanySummary[] }>('/api/access/companies', signIn);
  const [selection, setSelection] = useState(initial);
  const [mode, setMode] = useState(account.displayMode);
  const [modeFailed, setModeFailed] = useState(false);

  // The address keeps the selection across reloads. Ids are checked by the server on every read.
  function select(next: Selection) {
    const value = { ...selection, ...next };
    setSelection(value);
    const query = new URLSearchParams();
    for (const [name, item] of Object.entries(value)) if (item) query.set(name, item);
    window.history.replaceState(null, '', window.location.pathname + '?' + query);
  }
  async function switchMode(displayMode: 'Pro' | 'Lite') {
    const previous = mode;
    setMode(displayMode);
    setModeFailed(false);
    try {
      await sendJson('/api/account/settings', {
        name: account.name,
        language: account.language,
        displayMode,
      });
    } catch {
      setMode(previous);
      setModeFailed(true);
    }
  }
  async function leave() {
    try {
      await sendJson('/api/account/logout', {});
    } finally {
      signIn();
    }
  }

  // Pro tables carry every column, so they get a wider page.
  const width = mode === 'Pro' ? 'max-w-7xl' : 'max-w-5xl';
  const list = companies.data?.companies;
  const company = list?.find((row) => row.id === selection.company) ?? list?.[0];
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className={cn('mx-auto flex flex-wrap items-center gap-2 px-4 py-2', width)}>
          <span className="font-bold">{t('brand')}</span>
          <Badge tone="success">{t('serverData')}</Badge>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <ChoiceBar
              label={t('mode')}
              value={mode}
              options={[
                { value: 'Lite', label: 'Lite' },
                { value: 'Pro', label: 'Pro' },
              ]}
              onValueChange={(value) => void switchMode(value)}
            />
            <LocaleSwitcher />
            <ThemeSwitcher />
            <Button size="sm" variant="ghost" onClick={() => void leave()}>
              {t('signOut')}
            </Button>
          </div>
        </div>
      </header>
      <p className="bg-muted px-4 py-2 text-center text-xs text-muted-foreground">{t('notice')}</p>
      <main className={cn('mx-auto grid gap-4 px-4 py-5', width)}>
        <div>
          <h1 className="text-heading font-bold tracking-tight wrap-anywhere">
            {company?.name ?? t('title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {account.name || account.email} ·{' '}
            <a className="text-primary underline" href={'/' + locale + '/account'}>
              {t('account')}
            </a>
          </p>
        </div>
        <p className="text-sm text-muted-foreground">{t(`modeHint.${mode}`)}</p>
        {modeFailed && <FormError>{t('modeFailed')}</FormError>}
        {!list ? (
          <Pending error={companies.error} retry={companies.reload} />
        ) : !company ? (
          <Onboarding
            onSignIn={signIn}
            onCreated={(id) => {
              select({ company: id });
              companies.reload();
            }}
          />
        ) : (
          <>
            {list.length > 1 && (
              <label className="grid max-w-sm gap-1 text-sm font-semibold">
                {t('company')}
                <Select
                  value={company.id}
                  onChange={(event) =>
                    select({ company: event.target.value, registration: undefined })
                  }
                >
                  {list.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <CompanyView
              key={company.id}
              companyId={company.id}
              pro={mode === 'Pro'}
              selection={selection}
              select={select}
              onExpired={signIn}
            />
          </>
        )}
      </main>
    </div>
  );
}

function CompanyView({
  companyId,
  pro,
  selection,
  select,
  onExpired,
}: {
  companyId: string;
  pro: boolean;
  selection: Selection;
  select: (next: Selection) => void;
  onExpired: () => void;
}) {
  const t = useTranslations('ServerApp');
  const companies = useTranslations('Companies');
  const registrations = useLoad<{ registrations: RegistrationSummary[] }>(
    `/api/access/companies/${companyId}/registrations`,
    onExpired,
  );
  const list = registrations.data?.registrations;
  const registration = list?.find((row) => row.id === selection.registration) ?? list?.[0];
  if (!list) return <Pending error={registrations.error} retry={registrations.reload} />;
  if (!registration) return <p role="status">{t('noRegistration')}</p>;
  const label = (row: RegistrationSummary) =>
    (row.name || companies(row.jurisdiction === 'PMR' ? 'pmr' : 'moldova')) +
    ' · ' +
    row.baseCurrency;
  return (
    <>
      {list.length > 1 && (
        <ChoiceBar
          label={t('registration')}
          value={registration.id}
          options={list.map((row) => ({ value: row.id, label: label(row) }))}
          onValueChange={(id) => select({ registration: id })}
        />
      )}
      <Workspace
        key={registration.id}
        scope={{
          companyId,
          registrationId: registration.id,
          jurisdiction: registration.jurisdiction,
        }}
        pro={pro}
        section={sections.find((item) => item === selection.section) ?? 'home'}
        onSection={(section) => select({ section })}
        onExpired={onExpired}
      />
    </>
  );
}

function Workspace({
  scope,
  pro,
  section,
  onSection,
  onExpired,
}: {
  scope: Scope;
  pro: boolean;
  section: Section;
  onSection: (section: Section) => void;
  onExpired: () => void;
}) {
  const t = useTranslations('ServerApp');
  const lite = useTranslations('LiteOperations');
  const permissions = useLoad<{ permissions: Permission[] }>(
    `/api/access/companies/${scope.companyId}/registrations/${scope.registrationId}/permissions?jurisdiction=${scope.jurisdiction}`,
    onExpired,
  );
  const [panel, setPanel] = useState<Panel>();
  const [version, setVersion] = useState(0);
  const guard = useLeaveGuard();
  const granted = permissions.data?.permissions;
  if (!granted) return <Pending error={permissions.error} retry={permissions.reload} />;
  if (!granted.includes('finance.read')) return <p role="status">{t('noFinance')}</p>;
  const context: Context = {
    scope,
    pro,
    can: (permission) => granted.includes(permission),
    onExpired,
  };
  const changed = () => setVersion((value) => value + 1);
  function close() {
    guard.reset();
    setPanel(undefined);
  }
  const open = (id: string) => setPanel({ mode: 'view', id });
  return (
    <>
      <nav aria-label={t('navigation')} className="flex flex-wrap gap-1 border-b border-border">
        {sections.map((item) => (
          <button
            key={item}
            type="button"
            aria-current={section === item ? 'page' : undefined}
            onClick={() => onSection(item)}
            className="min-h-11 border-b-2 border-transparent px-3 text-sm font-semibold text-muted-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground"
          >
            {t(`nav.${item}`)}
          </button>
        ))}
      </nav>
      {context.can('finance.create') && (section === 'home' || section === 'operations') && (
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {(['income', 'expense'] as const).map((type) => (
            <Button
              key={type}
              size="lg"
              className="max-sm:px-2 max-sm:text-sm"
              onClick={() => setPanel({ mode: 'new', type })}
            >
              {type === 'income' ? (
                <ArrowDownLeft aria-hidden="true" />
              ) : (
                <ArrowUpRight aria-hidden="true" />
              )}
              {t(`add.${type}`)}
            </Button>
          ))}
        </div>
      )}
      {section === 'home' ? (
        <Home
          context={context}
          version={version}
          onOpen={open}
          onOperations={() => onSection('operations')}
          onAccounts={() => onSection('accounts')}
        />
      ) : section === 'operations' ? (
        <Operations context={context} version={version} onOpen={open} />
      ) : (
        <Directories key={section} context={context} resource={section} onChanged={changed} />
      )}
      <Dialog
        responsive
        open={Boolean(panel)}
        onOpenChange={(value) => {
          if (!value && guard.mayClose()) close();
        }}
        title={panel?.mode === 'new' ? t(`add.${panel.type}`) : lite('panel.details')}
        description={t('serverData')}
        closeLabel={lite('leave.close')}
      >
        {guard.asking && <LeaveNotice onStay={guard.stay} onLeave={close} />}
        {panel?.mode === 'new' ? (
          <EntryForm
            key={panel.type}
            context={context}
            type={panel.type}
            onDirty={guard.setDirty}
            onSaved={() => {
              close();
              changed();
            }}
            onAccounts={() => {
              close();
              onSection('accounts');
            }}
          />
        ) : panel ? (
          <EntryDetails key={panel.id} context={context} id={panel.id} onChanged={changed} />
        ) : null}
      </Dialog>
    </>
  );
}
