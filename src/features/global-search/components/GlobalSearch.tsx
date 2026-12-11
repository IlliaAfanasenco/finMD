'use client';

import { Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Input } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Overlays';
import { latestSnapshot } from '@/domain/reporting/service';
import { reportingHref, reportingSections } from '@/features/reporting/navigation';
import { useReportingState } from '@/features/reporting/reporting-store';
import { accountingHref, accountingSections } from '@/features/accounting/navigation';
import { useAccountingState } from '@/features/accounting/use-accounting';
import { navigation } from '@/config/navigation';
import { selectCompany } from '@/features/companies/company-context';
import { documentHref } from '@/features/documents/model';
import { useFinance } from '@/features/finance/use-finance';
import { routeAllowed } from '@/features/access-management/route-access';
import { useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { searchEntries, searchGroups, type SearchEntry } from '../search.service';
import { rememberSearch, useRecentSearches } from '../use-recent-searches';

export function GlobalSearch() {
  const t = useTranslations('Search');
  const finance = useTranslations('Finance');
  const accounting = useTranslations('Accounting');
  const accountingState = useAccountingState();
  const reporting = useTranslations('Reporting');
  const reportingState = useReportingState();
  const nav = useTranslations('Navigation');
  const data = useTranslations('Dashboard.data');
  const shell = useTranslations('Shell');
  const locale = useLocale();
  const router = useRouter();
  const { companies, company, workspace, access, canInCompany } = useFinance();
  const recents = useRecentSearches(access.userId + ':' + company.id);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const focusBeforeShortcut = useRef<HTMLElement | null>(null);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function keyboardShortcut(event: globalThis.KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')
      ) {
        event.preventDefault();
        focusBeforeShortcut.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setOpen(true);
      }
    }
    window.addEventListener('keydown', keyboardShortcut);
    return () => window.removeEventListener('keydown', keyboardShortcut);
  }, []);

  const entries: SearchEntry[] = open
    ? [
        ...navigation
          .filter(({ href }) => routeAllowed(href, canInCompany))
          .map(({ key, href }) => ({
            id: key,
            href,
            title: nav(key),
            group: 'sections' as const,
          })),
        ...accountingSections
          .filter((name) => name !== 'overview' && canInCompany('accounting.read'))
          .map((name): SearchEntry => ({
            id: 'accounting:' + name,
            href: accountingHref(name),
            title: accounting(`sections.${name}`),
            group: 'sections',
          })),
        ...reportingSections
          .filter(() => canInCompany('reporting.read'))
          .map((section): SearchEntry => ({
            id: 'reporting:' + section,
            group: 'sections',
            title: reporting(`sections.${section}`),
            href: reportingHref(section),
          })),
        ...reportingState.reports
          .filter((row) => row.context.companyId === company.id)
          .map((row): SearchEntry => ({
            id: row.id,
            group: 'reports',
            title: [
              reporting('demoTitle'),
              row.context.jurisdiction.toUpperCase(),
              row.context.start,
              latestSnapshot(row).values.explanation,
            ]
              .filter(Boolean)
              .join(' · '),
            href: reportingHref('archive', {
              registration: row.context.registrationId,
              period: row.context.periodId,
              report: row.id,
            }),
          })),
        ...accountingState.entries
          .filter((row) => row.companyId === company.id)
          .map((row): SearchEntry => ({
            id: row.id,
            group: 'accounting',
            title: row.memo,
            href: accountingHref(row.kind.startsWith('opening') ? 'opening-balances' : 'journal', {
              registration: row.registrationId,
              period: row.periodId,
              record: row.id,
            }),
          })),
        ...companies.map((item) => ({
          id: item.id,
          href: '/companies',
          title: item.name,
          group: 'companies' as const,
          companyId: item.id,
        })),
        ...workspace.state.transactions.map((row): SearchEntry => {
          const fixture = workspace.fixtures.get(row.id);
          const title =
            fixture?.description && fixture.title === row.description
              ? data(fixture.description)
              : row.description;
          return {
            id: row.id,
            title: workspace.partialTransfers.has(row.id)
              ? finance('partialTransfer')
              : title + ' · ' + row.number,
            group: 'transactions',
            href: '/transactions?record=' + encodeURIComponent(row.id),
          };
        }),
        ...workspace.state.parties.map((row): SearchEntry => ({
          id: row.id,
          title: row.name,
          group: 'counterparties',
          href: '/counterparties/' + encodeURIComponent(row.id),
        })),
        ...workspace.documents
          .filter((row) => !row.archived)
          .map((row): SearchEntry => ({
            id: row.id,
            title: row.title,
            group: 'documents',
            href: documentHref(row.id),
          })),
      ]
    : [];
  const hasQuery = query.trim().length > 0;
  const results = searchEntries(entries, query, locale);
  const count = hasQuery ? results.length : recents.length;

  function updateQuery(value: string) {
    setQuery(value);
    setActive(-1);
  }
  function choose(index: number) {
    if (!hasQuery) {
      const recent = recents[index];
      if (recent) updateQuery(recent);
      inputRef.current?.focus();
      return;
    }
    const result = results[index];
    if (!result) return;
    rememberSearch(access.userId + ':' + company.id, query);
    if (result.companyId) selectCompany(result.companyId);
    setOpen(false);
    updateQuery('');
    router.push(result.href);
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && count) {
      event.preventDefault();
      choose(Math.max(active, 0));
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && count) {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const next =
        active === -1 && direction === -1 ? count - 1 : (active + direction + count) % count;
      setActive(next);
      document.getElementById(listId + '-' + next)?.scrollIntoView({ block: 'nearest' });
    }
  }

  function option(label: string, index: number, key: string) {
    return (
      <li
        key={key}
        id={listId + '-' + index}
        role="option"
        aria-selected={active === index}
        className={cn(
          'flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm break-words hover:bg-muted',
          active === index && 'bg-secondary text-secondary-foreground',
        )}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => choose(index)}
      >
        {label}
      </li>
    );
  }

  return (
    <Dialog
      responsive
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) updateQuery('');
      }}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        inputRef.current?.focus();
      }}
      onCloseAutoFocus={(event) => {
        if (focusBeforeShortcut.current?.isConnected) {
          event.preventDefault();
          focusBeforeShortcut.current.focus();
        }
        focusBeforeShortcut.current = null;
      }}
      title={t('title')}
      description={t('description', { company: company.name })}
      closeLabel={shell('close')}
      trigger={
        <Button
          variant="ghost"
          aria-label={t('short') + ' ' + t('shortcut')}
          title={t('title')}
          aria-keyshortcuts="Meta+K Control+K"
          className="size-11 min-h-11 px-0 xl:w-auto xl:justify-start xl:border xl:border-border xl:bg-background xl:px-3"
        >
          <Search aria-hidden="true" />
          <span className="hidden xl:inline">{t('short')}</span>
          <kbd className="hidden rounded-sm bg-muted px-1 text-[0.6875rem] text-muted-foreground xl:inline">
            {t('shortcut')}
          </kbd>
        </Button>
      }
    >
      <Input
        ref={inputRef}
        role="combobox"
        aria-label={t('title')}
        aria-autocomplete="list"
        aria-expanded={count > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? listId + '-' + active : undefined}
        autoComplete="off"
        maxLength={120}
        placeholder={t('placeholder')}
        value={query}
        onChange={(event) => updateQuery(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {count === 0 && (
        <p role="status" className="py-2 text-sm text-muted-foreground">
          {t(hasQuery ? 'empty' : 'hint')}
        </p>
      )}
      <div
        id={listId}
        role="listbox"
        aria-label={t('results')}
        hidden={!count}
        className="max-h-[45dvh] overflow-y-auto"
      >
        {hasQuery ? (
          searchGroups.map((group) => {
            const grouped = results.filter((item) => item.group === group);
            return (
              grouped.length > 0 && (
                <ul key={group} role="group" aria-label={t(group)} className="mb-1">
                  <li
                    role="presentation"
                    className="px-3 py-1 text-xs font-semibold text-muted-foreground"
                  >
                    {t(group)}
                  </li>
                  {grouped.map((item) => option(item.title, results.indexOf(item), item.id))}
                </ul>
              )
            );
          })
        ) : (
          <ul role="group" aria-label={t('recent')}>
            <li
              role="presentation"
              className="px-3 py-1 text-xs font-semibold text-muted-foreground"
            >
              {t('recent')}
            </li>
            {recents.map((item, index) => option(item, index, item))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
