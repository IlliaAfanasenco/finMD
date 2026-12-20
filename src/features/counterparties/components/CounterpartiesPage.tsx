'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/Controls';
import { FieldGroup, FormError, FormField } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader, SectionHeader } from '@/components/ui/Headers';
import { StatusBadge } from '@/components/ui/Badge';
import { jurisdictions, partyRoles, partyTypes, type Counterparty } from '@/domain/finance/model';
import {
  ChoiceField,
  choices,
  DetailList,
  DocumentPicker,
  TextField,
} from '@/features/finance/components/FinanceFields';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { RegistryDialog } from '@/features/finance/components/RegistryDialog';
import { AuditHistory } from '@/features/finance/components/AuditHistory';
import { documentIds, fieldText } from '@/features/finance/form-values';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { useDisplayMode } from '@/features/experience/display-mode';
import { LitePartiesPage } from '@/features/lite-parties/components/LitePartiesPage';
import { documentHref } from '@/features/documents/model';
import { Link } from '@/i18n/navigation';

const textNames = [
  'name',
  'registrationData',
  'taxId',
  'address',
  'email',
  'phone',
  'contact',
  'bankDetails',
  'note',
] as const;

export function CounterpartyEditor({
  session,
  party,
  onSaved,
  initialOpen,
}: {
  session: FinanceSession;
  party?: Counterparty;
  onSaved: () => void;
  initialOpen?: boolean;
}) {
  const t = useTranslations('Finance');
  const labels = useFinanceLabels();
  const [registrationId, setRegistration] = useState(party?.registrationId ?? '');
  const companies = useTranslations('Companies');
  const title = t(party ? 'edit' : 'newCounterparty');
  return (
    <RegistryDialog
      session={session}
      title={title}
      initialOpen={initialOpen}
      allowDuplicates
      onSaved={onSaved}
      trigger={<Button>{title}</Button>}
      command={(data) => ({
        entity: 'parties',
        value: {
          ...Object.fromEntries(
            textNames.map((name) => [
              name === 'registrationData' ? 'registration' : name,
              fieldText(data, name),
            ]),
          ),
          id: party?.id ?? crypto.randomUUID(),
          companyId: session.company.id,
          registrationId: fieldText(data, 'registrationId') || undefined,
          role: fieldText(data, 'role'),
          type: fieldText(data, 'type'),
          jurisdiction: fieldText(data, 'jurisdiction'),
          archived: party?.archived ?? false,
          documentIds: documentIds(data),
        },
      })}
    >
      <FieldGroup className="sm:grid-cols-2">
        <ChoiceField
          name="registrationId"
          label={t('registration')}
          options={[
            { value: '', label: t('none') },
            ...session.workspace.state.registrations.map((row) => ({
              value: row.id,
              label: labels.registration(row),
            })),
          ]}
          value={registrationId}
          onChange={(event) => setRegistration(event.target.value)}
        />

        <ChoiceField
          name="role"
          label={t('role')}
          options={choices(partyRoles, t)}
          defaultValue={party?.role}
        />
        <ChoiceField
          name="type"
          label={t('type')}
          options={choices(partyTypes, t)}
          defaultValue={party?.type ?? 'organization'}
        />
        <ChoiceField
          name="jurisdiction"
          label={t('jurisdiction')}
          options={choices(jurisdictions, companies)}
          defaultValue={party?.jurisdiction ?? session.company.jurisdiction}
        />
        {textNames.map((name) => (
          <TextField
            key={name}
            name={name}
            label={t(name)}
            type={name === 'email' ? 'email' : name === 'phone' ? 'tel' : 'text'}
            multiline={name === 'note'}
            required={name === 'name'}
            defaultValue={party?.[name === 'registrationData' ? 'registration' : name]}
          />
        ))}
      </FieldGroup>
      <DocumentPicker
        registrationId={registrationId || session.workspace.primaryId}
        documents={session.workspace.documents}
        initial={party?.documentIds}
      />
      <p className="text-sm text-muted-foreground">{t('accountNote')}</p>
    </RegistryDialog>
  );
}

export function CounterpartiesPage({ partyId, create }: { partyId?: string; create?: boolean }) {
  const session = useFinance();
  const t = useTranslations('Finance');
  const nav = useTranslations('Navigation');
  const mode = useDisplayMode();
  if (!session.ready) return <LoadingState label={t('loading')} />;
  if (partyId) {
    const party = session.workspace.state.parties.find(({ id }) => id === partyId);
    return party ? (
      <CounterpartyDetail key={session.company.id + party.id} session={session} party={party} />
    ) : (
      <EmptyState
        titleAs="h1"
        title={t('empty')}
        action={
          <Link className="text-primary" href="/counterparties">
            {nav('counterparties')}
          </Link>
        }
      />
    );
  }
  const View = mode === 'Lite' ? LitePartiesPage : CounterpartyList;
  return <View key={session.company.id + String(create)} session={session} create={create} />;
}

function CounterpartyList({ session, create }: { session: FinanceSession; create?: boolean }) {
  const t = useTranslations('Finance');
  const nav = useTranslations('Navigation');
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(false);
  const parties = session.workspace.state.parties
    .filter((row) =>
      [row.name, row.email, row.taxId, row.contact]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="grid gap-4">
      <PageHeader
        title={nav('counterparties')}
        description={session.company.name}
        actions={
          <CounterpartyEditor
            session={session}
            initialOpen={create}
            onSaved={() => setSaved(true)}
          />
        }
      />
      {saved && (
        <p role="status" className="text-sm text-success">
          {t('saved')}
        </p>
      )}
      <Card className="grid gap-3">
        <div className="max-w-sm">
          <FormField id="party-search" label={t('search')}>
            {(props) => (
              <SearchInput
                {...props}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            )}
          </FormField>
        </div>
        {!parties.length && <EmptyState title={t('empty')} />}
        <ul className="divide-y divide-border">
          {parties.map((party) => (
            <li key={party.id}>
              <Link
                className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2 text-sm hover:text-primary"
                href={'/counterparties/' + encodeURIComponent(party.id)}
              >
                <span className="font-medium wrap-anywhere">{party.name}</span>
                <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  {t(party.role)} · {t(party.type)}{' '}
                  <StatusBadge>{t(party.archived ? 'archived' : 'active')}</StatusBadge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function CounterpartyDetail({ session, party }: { session: FinanceSession; party: Counterparty }) {
  const t = useTranslations('Finance');
  const nav = useTranslations('Navigation');
  const companies = useTranslations('Companies');
  const [notice, setNotice] = useState(false);
  const [error, setError] = useState('');
  const { state, documents } = session.workspace;
  const operations = state.transactions.filter(({ partyId }) => partyId === party.id);
  const invoices = state.invoices.filter(({ partyId }) => partyId === party.id);
  const links = new Set([
    ...party.documentIds,
    ...operations.flatMap(({ documentIds }) => documentIds),
    ...invoices.flatMap(({ documentIds }) => documentIds),
  ]);
  function showSaved() {
    setError('');
    setNotice(true);
  }
  return (
    <div className="grid min-w-0 gap-4">
      <Link href="/counterparties" className="text-sm text-primary">
        {nav('counterparties')}
      </Link>
      <PageHeader
        title={party.name}
        description={session.company.name}
        actions={
          <div className="flex flex-wrap gap-2">
            <CounterpartyEditor session={session} party={party} onSaved={showSaved} />
            <Button
              variant="outline"
              onClick={async () => {
                const result = await session.save({
                  entity: 'parties',
                  value: { ...party, archived: !party.archived },
                  allowDuplicate: true,
                });
                if (result) setError(t(result === 'duplicate' ? 'possibleDuplicate' : result));
                else showSaved();
              }}
            >
              {t(party.archived ? 'restore' : 'archive')}
            </Button>
          </div>
        }
      />
      {notice && (
        <p role="status" className="text-sm text-success">
          {t('saved')}
        </p>
      )}
      {error && <FormError>{error}</FormError>}
      <Card>
        <DetailList
          rows={[
            [t('status'), t(party.archived ? 'archived' : 'active')],
            [t('role'), t(party.role)],
            [t('type'), t(party.type)],
            [t('jurisdiction'), companies(party.jurisdiction)],
            ...textNames
              .filter((key) => key !== 'name')
              .map(
                (key) =>
                  [
                    t(key),
                    party[key === 'registrationData' ? 'registration' : key] || t('none'),
                  ] as const,
              ),
          ]}
        />
      </Card>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="grid content-start gap-2">
          <SectionHeader title={nav('transactions')} />
          <Link
            className="text-sm text-primary"
            href={'/transactions?party=' + encodeURIComponent(party.id)}
          >
            {nav('transactions')} ({operations.length})
          </Link>
          {operations
            .toSorted((a, b) => b.date.localeCompare(a.date))
            .slice(0, 5)
            .map((row) => (
              <Link
                className="text-sm wrap-anywhere hover:text-primary"
                key={row.id}
                href={'/transactions?record=' + encodeURIComponent(row.id)}
              >
                {row.number} · {row.date}
              </Link>
            ))}
        </Card>
        <Card className="grid content-start gap-2">
          <SectionHeader title={nav('invoices')} />
          <Link
            className="text-sm text-primary"
            href={'/invoices?party=' + encodeURIComponent(party.id)}
          >
            {nav('invoices')} ({invoices.length})
          </Link>
          {invoices
            .toSorted((a, b) => b.date.localeCompare(a.date))
            .slice(0, 5)
            .map((row) => (
              <Link
                className="text-sm wrap-anywhere hover:text-primary"
                key={row.id}
                href={'/invoices?record=' + encodeURIComponent(row.id)}
              >
                {row.number} · {row.date}
              </Link>
            ))}
        </Card>
        <Card className="grid content-start gap-2">
          <SectionHeader title={t('documents')} />
          {!links.size && <p className="text-sm text-muted-foreground">{t('none')}</p>}
          {documents
            .filter(({ id }) => links.has(id))
            .map(({ id, title }) => (
              <Link
                className="text-sm wrap-anywhere hover:text-primary"
                key={id}
                href={documentHref(id)}
              >
                {title}
              </Link>
            ))}
        </Card>
      </div>
      <Card>
        <AuditHistory events={state.audit.filter(({ entityId }) => entityId === party.id)} />
      </Card>
    </div>
  );
}
