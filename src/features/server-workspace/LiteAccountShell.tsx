'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Boxes, Ellipsis } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import { LocaleSwitcher } from '@/components/navigation/LocaleSwitcher';
import { SidebarItem } from '@/components/navigation/SidebarItem';
import { ThemeSwitcher } from '@/components/navigation/ThemeSwitcher';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { Dialog, Sheet } from '@/components/ui/Overlays';
import { navigationFor, type DisplayMode } from '@/config/navigation';
import { AccountProvider } from '@/features/experience/components/AccountProvider';
import { useSaveDisplayMode, type SignedInAccount } from '@/features/experience/display-mode';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import type { Permission } from '@/domain/access/permissions';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import type { CompanySummary, RegistrationSummary } from '@/server/access/service';
import { sendJson, useLoad } from './api';
import type { Context, Scope } from './types';
import { Directories, type Directory } from './components/Directories';
import { Documents } from './components/Documents';
import { DueCalendar } from './components/DueCalendar';
import { EntryDetails } from './components/EntryDetails';
import { EntryForm } from './components/EntryForm';
import { Home } from './components/Home';
import { Invoices } from './components/Invoices';
import { Pending } from './components/Messages';
import { Onboarding } from './components/Onboarding';
import { Operations } from './components/Operations';
import { TransferForm } from './components/TransferForm';

const maxCompanies = 5;
type Selection = { company?: string; registration?: string };
type EntryType = 'income' | 'expense';
type Panel = { mode: 'new'; type: EntryType | 'transfer' } | { mode: 'view'; id: string };
type View =
  | { kind: 'home' }
  | { kind: 'operations'; type?: EntryType }
  | { kind: 'invoices' }
  | { kind: 'documents' }
  | { kind: 'calendar' }
  | { kind: 'directory'; resource: Directory };

// Sections with a server side, by the first segment of the shared route.
const views: Record<string, View> = {
  dashboard: { kind: 'home' },
  transactions: { kind: 'operations' },
  income: { kind: 'operations', type: 'income' },
  expenses: { kind: 'operations', type: 'expense' },
  invoices: { kind: 'invoices' },
  documents: { kind: 'documents' },
  calendar: { kind: 'calendar' },
  banking: { kind: 'directory', resource: 'accounts' },
  counterparties: { kind: 'directory', resource: 'counterparties' },
  'financial-categories': { kind: 'directory', resource: 'categories' },
};
const groups = navigationFor('Lite').groups.map((group) => ({
  key: group.key,
  items: group.items,
}));
const mobileItems = [groups[0].items[0], groups[0].items[1]];

function readSelection(): Selection {
  if (typeof window === 'undefined') return {};
  const query = new URLSearchParams(window.location.search);
  return {
    company: query.get('company') ?? undefined,
    registration: query.get('registration') ?? undefined,
  };
}

// The main app for a signed-in person in Lite. It takes the place of the demo shell, so no demo
// store is mounted and every figure on the screen comes from the server.
export function LiteAccountShell({ account }: { account: SignedInAccount }) {
  return (
    <AccountProvider account={account}>
      <Shell account={account} />
    </AccountProvider>
  );
}

function Shell({ account }: { account: SignedInAccount }) {
  const t = useTranslations('ServerApp');
  const text = useTranslations('AccountShell');
  const shell = useTranslations('Shell');
  const mobile = useTranslations('Mobile');
  const experience = useTranslations('Experience');
  const companiesText = useTranslations('Companies');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const signIn = useCallback(
    () => window.location.replace('/' + locale + '/auth/sign-in'),
    [locale],
  );
  const companies = useLoad<{ companies: CompanySummary[] }>('/api/access/companies', signIn);
  const [selection, setSelection] = useState(readSelection);
  const [panel, setPanel] = useState<Panel>();
  const [menu, setMenu] = useState(false);
  const [modeFailed, setModeFailed] = useState(false);
  const saveMode = useSaveDisplayMode();

  // Menu links drop the query, so the choice is written back for a reload.
  // Ids are checked by the server on every read.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(selection)) {
      if (value) query.set(name, value);
      else query.delete(name);
    }
    const search = query.size ? '?' + query : '';
    if (search !== window.location.search)
      window.history.replaceState(null, '', window.location.pathname + search);
  }, [selection, pathname]);

  const [adding, setAdding] = useState(false);
  const list = companies.data?.companies;
  const company = list?.find((row) => row.id === selection.company) ?? list?.[0];
  const registrations = useLoad<{ registrations: RegistrationSummary[] }>(
    company ? `/api/access/companies/${company.id}/registrations` : undefined,
    signIn,
  );
  const [addFailed, setAddFailed] = useState(false);
  const places = registrations.data?.registrations;
  const registration = places?.find((row) => row.id === selection.registration) ?? places?.[0];
  const placeLabel = (row: RegistrationSummary) =>
    (row.name || companiesText(row.jurisdiction === 'PMR' ? 'pmr' : 'moldova')) +
    ' · ' +
    row.baseCurrency;

  function switchMode(mode: DisplayMode) {
    if (mode === 'Pro') void saveMode(mode).then((saved) => setModeFailed(!saved));
  }
  async function leave() {
    try {
      await sendJson('/api/account/logout', {});
    } finally {
      signIn();
    }
  }

  const menuItems = (
    <nav aria-label={t('navigation')} className="grid gap-0.5">
      {groups.flatMap(({ items }) =>
        items.map((item) => (
          <SidebarItem
            key={item.key}
            item={item}
            pathname={pathname}
            note={views[item.href.slice(1)] ? undefined : text('soon')}
            onNavigate={() => setMenu(false)}
          />
        )),
      )}
    </nav>
  );
  const mobileClass =
    'flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-center text-[0.6875rem] font-semibold leading-tight text-muted-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground [&_svg]:size-5';

  return (
    <div className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[228px_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-card p-3 focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {shell('skip')}
      </a>
      <aside className="sticky top-0 hidden h-dvh min-w-0 overflow-y-auto border-r border-border bg-card lg:block">
        <Link
          href="/dashboard"
          className="flex h-15 items-center gap-2.5 border-b border-border px-3 text-sm font-bold"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Boxes aria-hidden="true" className="size-4" />
          </span>
          <span className="leading-tight">
            <span className="block">{shell('brand')}</span>
            <span className="block text-xs font-semibold text-primary">Lite</span>
          </span>
        </Link>
        <div className="p-2">{menuItems}</div>
      </aside>
      <div className="min-w-0">
        <header className="border-b border-border bg-card">
          <div className="flex flex-wrap items-center gap-2 px-4 py-2">
            <Badge tone="success">{t('serverData')}</Badge>
            <div className="ms-auto flex flex-wrap items-center gap-2">
              <ChoiceBar
                label={experience('label')}
                value="Lite"
                options={[
                  { value: 'Lite', label: 'Lite' },
                  { value: 'Pro', label: 'Pro' },
                ]}
                onValueChange={switchMode}
              />
              <LocaleSwitcher />
              <ThemeSwitcher />
              <Button size="sm" variant="ghost" onClick={() => void leave()}>
                {t('signOut')}
              </Button>
            </div>
          </div>
        </header>
        <p className="bg-muted px-4 py-2 text-center text-xs text-muted-foreground">
          {t('notice')}
        </p>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto grid max-w-5xl gap-4 px-4 pt-5 pb-24 lg:pb-8"
        >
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
          {modeFailed && <FormError>{experience('failed')}</FormError>}
          {!list ? (
            <Pending error={companies.error} retry={companies.reload} />
          ) : !company || adding ? (
            <Onboarding
              onSignIn={signIn}
              onCancel={company ? () => setAdding(false) : undefined}
              onCreated={(id) => {
                setSelection({ company: id });
                setAdding(false);
                companies.reload();
              }}
            />
          ) : (
            <>
              {list.length < maxCompanies && (
                <div>
                  <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
                    {t('onboarding.add')}
                  </Button>
                </div>
              )}
              {list.length > 1 && (
                <label className="grid max-w-sm gap-1 text-sm font-semibold">
                  {t('company')}
                  <Select
                    value={company.id}
                    onChange={(event) => setSelection({ company: event.target.value })}
                  >
                    {list.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              {!places ? (
                <Pending error={registrations.error} retry={registrations.reload} />
              ) : !registration ? (
                <p role="status">{t('noRegistration')}</p>
              ) : (
                <>
                  {places.length === 1 && (
                    <Button
                      variant="outline"
                      className="sm:w-fit"
                      onClick={() => {
                        const jurisdiction =
                          registration.jurisdiction === 'PMR' ? 'MOLDOVA' : 'PMR';
                        void sendJson(
                          '/api/workspace',
                          { companyId: company.id, jurisdiction, language: locale },
                          undefined,
                          'PATCH',
                        ).then(
                          (result) => {
                            registrations.reload();
                            setSelection({
                              company: company.id,
                              registration: (result as { registrationId: string }).registrationId,
                            });
                          },
                          () => setAddFailed(true),
                        );
                      }}
                    >
                      {t(
                        registration.jurisdiction === 'PMR'
                          ? 'addRegistration.moldova'
                          : 'addRegistration.pmr',
                      )}
                    </Button>
                  )}
                  {addFailed && <FormError>{t('addRegistration.failed')}</FormError>}
                  {places.length > 1 && (
                    <ChoiceBar
                      label={t('registration')}
                      value={registration.id}
                      options={places.map((row) => ({ value: row.id, label: placeLabel(row) }))}
                      onValueChange={(id) =>
                        setSelection({ company: company.id, registration: id })
                      }
                    />
                  )}
                  <Section
                    key={registration.id + pathname}
                    companies={list}
                    scope={{
                      companyId: company.id,
                      registrationId: registration.id,
                      jurisdiction: registration.jurisdiction,
                    }}
                    panel={panel}
                    setPanel={setPanel}
                    onNavigate={(href) => router.push(href)}
                    onExpired={signIn}
                    onPro={() => switchMode('Pro')}
                  />
                </>
              )}
            </>
          )}
        </main>
      </div>
      <nav
        aria-label={mobile('label')}
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 gap-0.5 border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {mobileItems.map(({ key, href, icon: Icon }) => (
          <Link
            key={key}
            href={href}
            aria-current={pathname === href ? 'page' : undefined}
            className={mobileClass}
          >
            <Icon aria-hidden="true" />
            {mobile(key === 'dashboard' ? 'dashboard' : 'liteOperations')}
          </Link>
        ))}
        {(['income', 'expense'] as const).map((type) => (
          <button
            key={type}
            type="button"
            className={mobileClass}
            disabled={!registration}
            onClick={() => {
              // The form lives on the server sections, so other routes open the home first.
              if (!views[pathname.split('/')[1] ?? '']) router.push('/dashboard');
              setPanel({ mode: 'new', type });
            }}
          >
            {type === 'income' ? (
              <ArrowDownLeft aria-hidden="true" />
            ) : (
              <ArrowUpRight aria-hidden="true" />
            )}
            {t(`types.${type}`)}
          </button>
        ))}
        <Sheet
          title={shell('menu')}
          description={shell('menuDescription')}
          closeLabel={shell('close')}
          open={menu}
          onOpenChange={setMenu}
          trigger={
            <button type="button" className={mobileClass}>
              <Ellipsis aria-hidden="true" />
              {mobile('more')}
            </button>
          }
        >
          {menuItems}
        </Sheet>
      </nav>
    </div>
  );
}

// One route of the app for one registration. Data of another scope is never carried over.
function Section({
  companies,
  scope,
  panel,
  setPanel,
  onNavigate,
  onExpired,
  onPro,
}: {
  companies: CompanySummary[];
  scope: Scope;
  panel?: Panel;
  setPanel: (panel?: Panel) => void;
  onNavigate: (href: string) => void;
  onExpired: () => void;
  onPro: () => void;
}) {
  const t = useTranslations('ServerApp');
  const text = useTranslations('AccountShell');
  const nav = useTranslations('Navigation');
  const lite = useTranslations('LiteOperations');
  const locale = useLocale();
  const pathname = usePathname();
  const permissions = useLoad<{ permissions: Permission[] }>(
    `/api/access/companies/${scope.companyId}/registrations/${scope.registrationId}/permissions?jurisdiction=${scope.jurisdiction}`,
    onExpired,
  );
  const [version, setVersion] = useState(0);
  const guard = useLeaveGuard();

  const segment = pathname.split('/')[1] ?? '';
  const view = views[segment];
  const title = groups
    .flatMap(({ items }) => [...items])
    .find((item) => item.href === '/' + segment);

  if (!view) {
    if (segment === 'companies')
      return (
        <section className="grid gap-3 rounded-lg border border-border bg-card p-5">
          <h2 className="text-section font-semibold">{text('companies')}</h2>
          <ul className="grid gap-1">
            {companies.map((row) => (
              <li key={row.id} className="wrap-anywhere">
                {row.name}
              </li>
            ))}
          </ul>
        </section>
      );
    const settings = segment === 'profile' || segment === 'settings';
    return (
      <section className="grid gap-3 rounded-lg border border-border bg-card p-5">
        <h2 className="text-section font-semibold">
          {title ? nav(title.key) : settings ? nav('account') : text('unavailableTitle')}
        </h2>
        {settings ? (
          <>
            <p className="text-sm text-muted-foreground">{text('settings')}</p>
            <a className="text-primary underline" href={'/' + locale + '/account'}>
              {text('openSettings')}
            </a>
          </>
        ) : (
          <>
            {title && <p className="font-semibold">{text('unavailableTitle')}</p>}
            <p className="text-sm text-muted-foreground">{text('unavailable')}</p>
            <Button variant="outline" className="sm:w-fit" onClick={onPro}>
              {text('openPro')}
            </Button>
          </>
        )}
      </section>
    );
  }

  const granted = permissions.data?.permissions;
  if (!granted) return <Pending error={permissions.error} retry={permissions.reload} />;
  if (!granted.includes('finance.read')) return <p role="status">{t('noFinance')}</p>;
  const context: Context = {
    scope,
    pro: false,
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
      {title && view.kind !== 'home' && (
        <h2 className="text-section font-semibold">{nav(title.key)}</h2>
      )}
      {context.can('finance.create') &&
        view.kind !== 'directory' &&
        view.kind !== 'invoices' &&
        view.kind !== 'documents' &&
        view.kind !== 'calendar' && (
          <div className="grid grid-cols-2 gap-2 sm:flex">
            {(['income', 'expense'] as const)
              .filter((type) => view.kind === 'home' || !view.type || view.type === type)
              .map((type) => (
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
            {context.can('finance.confirm') && view.kind === 'home' && (
              <Button
                size="lg"
                variant="outline"
                className="col-span-2 max-sm:text-sm"
                onClick={() => setPanel({ mode: 'new', type: 'transfer' })}
              >
                <ArrowLeftRight aria-hidden="true" />
                {t('add.transfer')}
              </Button>
            )}
          </div>
        )}
      {view.kind === 'home' ? (
        <Home
          context={context}
          version={version}
          onOpen={open}
          onOperations={() => onNavigate('/transactions')}
          onAccounts={() => onNavigate('/banking')}
        />
      ) : view.kind === 'operations' ? (
        <Operations context={context} version={version} type={view.type} onOpen={open} />
      ) : view.kind === 'calendar' ? (
        <DueCalendar context={context} onOpenInvoices={() => onNavigate('/invoices')} />
      ) : view.kind === 'documents' ? (
        <Documents context={context} onChanged={changed} />
      ) : view.kind === 'invoices' ? (
        <Invoices
          context={context}
          onChanged={changed}
          onCounterparties={() => onNavigate('/counterparties')}
        />
      ) : (
        <Directories context={context} resource={view.resource} onChanged={changed} />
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
        {panel?.mode === 'new' && panel.type === 'transfer' ? (
          <TransferForm
            context={context}
            onDirty={guard.setDirty}
            onSaved={() => {
              close();
              changed();
            }}
            onAccounts={() => {
              close();
              onNavigate('/banking');
            }}
          />
        ) : panel?.mode === 'new' && panel.type !== 'transfer' ? (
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
              onNavigate('/banking');
            }}
          />
        ) : panel?.mode === 'view' ? (
          <EntryDetails key={panel.id} context={context} id={panel.id} onChanged={changed} />
        ) : null}
      </Dialog>
    </>
  );
}
