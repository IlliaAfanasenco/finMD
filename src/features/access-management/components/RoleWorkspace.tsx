'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowUpRight, FilePlus, ListTodo } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Headers';
import { Badge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/forms/Controls';
import { Link } from '@/i18n/navigation';
import { selectCompany } from '@/features/companies/company-context';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { useReportingState } from '@/features/reporting/reporting-store';
import { useAccountingState } from '@/features/accounting/use-accounting';
import { DashboardPage } from '@/features/dashboard/components/DashboardPage';
import { useDisplayMode } from '@/features/experience/display-mode';
import { LiteHomePage } from '@/features/lite-home/components/LiteHomePage';
import { DocumentUploadDialog } from '@/features/documents/components/DocumentUploadDialog';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { routeAllowed } from '../route-access';
import { invitationService } from '@/domain/access/management';
import { assignmentActive } from '@/domain/access/authorization';
import { AccessDenied } from './AccessDenied';
import { PlatformAdminPage } from './PlatformAdminPage';
import { RoleSwitcher } from './RoleSwitcher';
import { OwnerTransfer } from './SettingsPage';

const links = [
  ['/finance', 'financeOverview'],
  ['/documents', 'documents'],
  ['/transactions', 'transactions'],
  ['/accounting', 'ledger'],
  ['/taxes', 'taxes'],
  ['/reports', 'reports'],
  ['/calendar', 'calendar'],
  ['/tasks', 'tasks'],
  ['/users', 'employees'],
  ['/roles', 'roles'],
  ['/audit-log', 'auditLog'],
  ['/regulatory-library', 'regulatoryLibrary'],
  ['/settings', 'settings'],
  ['/notifications', 'notifications'],
] as const;

function WorkspaceLinks({ session }: { session: FinanceSession }) {
  const nav = useTranslations('Navigation');
  return (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {links
        .filter(([href]) => routeAllowed(href, session.canInCompany))
        .map(([href, key]) => (
          <Link
            href={href}
            key={href}
            className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            {nav(key)}
            <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        ))}
    </div>
  );
}

function AccountantWork({ session, external }: { session: FinanceSession; external: boolean }) {
  const t = useTranslations('Access');
  const a = useTranslations('Accounting');
  const reports = useReportingState();
  const accounting = useAccountingState();
  const [query, setQuery] = useState('');
  const [jurisdiction, setJurisdiction] = useState('');
  const scopeCompanies = session.companies.flatMap((company) => {
    const registrations = session.access.getAccessibleRegistrations(company.id);
    return company.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (!jurisdiction || registrations.some((row) => row.jurisdiction === jurisdiction))
      ? [{ company, registrations }]
      : [];
  });
  const queued = session.workspace.state.transactions.filter(
    (row) =>
      ['pending', 'posted'].includes(row.status) &&
      !accounting.entries.some(
        (entry) => entry.transactionId === row.id && entry.status === 'posted',
      ),
  );
  const statistics = [
    {
      label: 'reviewDocuments',
      href: '/documents',
      value: session.documents.filter((row) => row.status === 'review' && !row.archived).length,
    },
    { label: 'unprocessed', href: '/accounting/journal', value: queued.length },
    {
      label: 'drafts',
      href: '/taxes/drafts',
      value: reports.reports.filter(
        (row) =>
          !['internallyApproved', 'exported', 'archived'].includes(row.events.at(-1)?.status ?? ''),
      ).length,
    },
    {
      label: 'upcoming',
      href: '/taxes/calendar',
      value: reports.reminders.filter((row) => row.date >= session.today).length,
    },
    {
      label: 'openTasks',
      href: '/tasks',
      value: session.records.filter((row) => row.kind === 'task' && !row.archived).length,
    },
  ] as const;
  const sections = ['journal', 'ledger', 'trial-balance', 'reconciliation', 'closing'] as const;
  return (
    <div className="grid gap-4">
      {external && (
        <Card className="grid gap-3">
          <h2 className="font-semibold">{t('clients')}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={t('searchCompanies')}
              placeholder={t('searchCompanies')}
            />
            <Select
              aria-label={t('allJurisdictions')}
              value={jurisdiction}
              onChange={(event) => setJurisdiction(event.target.value)}
            >
              <option value="">{t('allJurisdictions')}</option>
              <option value="pmr">PMR</option>
              <option value="moldova">MOLDOVA</option>
            </Select>
          </div>
          {!scopeCompanies.length && <p className="text-sm">{t('noCompany')}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {scopeCompanies.map(({ company, registrations }) => (
              <div
                key={company.id}
                className="grid content-start gap-2 rounded-md border border-border p-3"
              >
                <h3 className="font-semibold">{company.name}</h3>
                <div className="flex flex-wrap gap-1">
                  <Badge>{t('serviceActive')}</Badge>
                  {registrations.map((row) => (
                    <Badge key={row.id}>{row.name || row.jurisdiction.toUpperCase()}</Badge>
                  ))}
                </div>
                <Button
                  size="sm"
                  className="w-fit"
                  variant="outline"
                  aria-pressed={session.company.id === company.id}
                  onClick={() => selectCompany(company.id)}
                >
                  {t(session.company.id === company.id ? 'currentClient' : 'selectClient')}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card className="grid gap-3">
        <h2 className="font-semibold">{session.company.name}</h2>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {statistics
            .filter(({ href }) => routeAllowed(href, session.canInCompany))
            .map(({ label, href, value }) => (
              <Link
                className="grid gap-1 rounded-md border border-border p-3 hover:bg-muted"
                key={label}
                href={href}
              >
                <strong className="text-xl tabular-nums">{value}</strong>
                <span className="text-sm">{t(label)}</span>
              </Link>
            ))}
        </div>
        {session.canInCompany('accounting.read') && (
          <div className="flex flex-wrap gap-2">
            {sections.map((section) => (
              <Link
                className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
                key={section}
                href={'/accounting/' + section}
              >
                {a(`sections.${section}`)}
              </Link>
            ))}
          </div>
        )}
      </Card>
      <WorkspaceLinks session={session} />
    </div>
  );
}

function EmployeeWorkspace({ session }: { session: FinanceSession }) {
  const t = useTranslations('Access');
  const nav = useTranslations('Navigation');
  return (
    <div className="grid gap-4">
      <Card className="grid gap-2 sm:flex sm:flex-wrap">
        <QuickActions
          initialKind="document"
          trigger={
            <Button>
              <FilePlus aria-hidden="true" />
              {t('upload')}
            </Button>
          }
        />
        <DocumentUploadDialog
          intent="receipt"
          trigger={<Button variant="outline">{t('receipt')}</Button>}
        />
        <DocumentUploadDialog
          intent="review"
          trigger={
            <Button variant="outline">
              <ListTodo aria-hidden="true" />
              {t('sendReview')}
            </Button>
          }
        />
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        {session.canInCompany('tasks.own') && (
          <Card className="grid gap-2">
            <Link className="font-medium text-primary underline" href="/tasks">
              {t('myTasks')}
            </Link>
            <strong className="text-2xl">
              {session.records.filter((row) => row.kind === 'task').length}
            </strong>
          </Card>
        )}
        {session.canInCompany('documents.own') && (
          <Card className="grid gap-2">
            <Link className="font-medium text-primary underline" href="/documents">
              {t('myDocuments')}
            </Link>
            <strong className="text-2xl">{session.documents.length}</strong>
          </Card>
        )}
      </div>
      <Link className="w-fit text-sm font-medium text-primary underline" href="/notifications">
        {nav('notifications')}
      </Link>
    </div>
  );
}

export function RoleWorkspace() {
  const t = useTranslations('Access');
  const session = useFinance();
  const mode = useDisplayMode();
  const { company, access, workspace } = session;
  const role = access.profile?.workspace;
  const memberships = access.state.memberships.filter(({ userId }) => userId === access.userId);
  const pending = access.state.invitations.some(
    (row) =>
      row.email === access.profile?.email &&
      invitationService.status(row, access.timestamp) === 'pending',
  );
  const unavailable = pending
    ? 'pending'
    : memberships.some(({ status }) => status === 'suspended')
      ? 'suspended'
      : memberships.some(
            ({ assignments }) =>
              assignments.length > 0 &&
              assignments.every((row) => !assignmentActive(row, access.timestamp)),
          )
        ? 'expired'
        : 'noCompany';
  const platform = access.can('platform.read', { kind: 'platform' });
  if (platform) return <PlatformAdminPage actions={<RoleSwitcher />} />;
  if (mode === 'Lite' && workspace.primaryId && session.canInCompany('finance.read'))
    return <LiteHomePage key={company.id} />;
  return (
    <div className="grid min-w-0 gap-4">
      {(role !== 'owner' && role !== 'entrepreneur') || !company.id ? (
        <PageHeader
          title={role ? t(`role.${role}`) : t('workspace')}
          description={company.name || t('demoDescription')}
          actions={<RoleSwitcher />}
        />
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-2">
          <Badge>{t(`role.${role}`)}</Badge>
          <RoleSwitcher />
        </div>
      )}
      {!company.id ? (
        <AccessDenied title={unavailable} />
      ) : !workspace.primaryId ? (
        <AccessDenied title="noRegistration" />
      ) : role === 'owner' || role === 'entrepreneur' ? (
        <>
          <WorkspaceLinks session={session} />
          {session.canInCompany('finance.read') && <DashboardPage />}
          {role === 'owner' && session.canCompany('roles.manage') && <OwnerTransfer />}
        </>
      ) : role === 'accountant' || role === 'externalAccountant' ? (
        <AccountantWork session={session} external={role === 'externalAccountant'} />
      ) : role === 'employee' ? (
        <EmployeeWorkspace session={session} />
      ) : (
        <WorkspaceLinks session={session} />
      )}
    </div>
  );
}
