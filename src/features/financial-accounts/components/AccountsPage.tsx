'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { FieldGroup, FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader, SectionHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { StatusBadge } from '@/components/ui/Badge';
import {
  accountTypes,
  currencies,
  jurisdictions,
  type FinancialAccount,
} from '@/domain/finance/model';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import {
  ChoiceField,
  choices,
  DetailList,
  TextField,
} from '@/features/finance/components/FinanceFields';
import { RegistryDialog } from '@/features/finance/components/RegistryDialog';
import { AuditHistory } from '@/features/finance/components/AuditHistory';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { accountBalances } from '@/features/finance/finance-data';
import { decimalText, fieldText } from '@/features/finance/form-values';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { useDisplayMode } from '@/features/experience/display-mode';
import { LiteAccountsPage } from '@/features/lite-accounts/components/LiteAccountsPage';
import { Link } from '@/i18n/navigation';

function AccountEditor({
  session,
  account,
  label,
  onSaved,
}: {
  session: FinanceSession;
  account?: FinancialAccount;
  label?: string;
  onSaved: () => void;
}) {
  const t = useTranslations('Finance');
  const labels = useFinanceLabels();
  const title = account ? t('edit') : t('newAccount');
  return (
    <RegistryDialog
      session={session}
      title={title}
      trigger={
        <Button variant={account ? 'outline' : 'primary'}>
          {!account && <Plus aria-hidden="true" />}
          {title}
        </Button>
      }
      onSaved={onSaved}
      command={(data) => ({
        entity: 'accounts',
        value: {
          id: account?.id ?? crypto.randomUUID(),
          companyId: session.company.id,
          registrationId: fieldText(data, 'registrationId') || undefined,
          name: fieldText(data, 'name'),
          type: fieldText(data, 'type'),
          currency: fieldText(data, 'currency'),
          bank: fieldText(data, 'bank'),
          maskedNumber: fieldText(data, 'maskedNumber'),
          openingAmount: decimalText(data, 'openingAmount'),
          openingDate: fieldText(data, 'openingDate'),
          note: fieldText(data, 'note'),
          archived: account?.archived ?? false,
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
          defaultValue={account?.registrationId ?? ''}
        />

        <TextField name="name" label={t('name')} required defaultValue={label} />
        <ChoiceField
          name="type"
          label={t('type')}
          options={choices(accountTypes, t)}
          defaultValue={account?.type}
        />
        <ChoiceField
          name="currency"
          label={t('currency')}
          options={choices(currencies, (value) => value)}
          defaultValue={account?.currency ?? session.workspace.currency}
        />
        <TextField
          name="openingAmount"
          label={t('openingAmount')}
          inputMode="decimal"
          required
          defaultValue={account?.openingAmount ?? '0.00'}
        />
        <TextField
          name="openingDate"
          label={t('openingDate')}
          type="date"
          required
          defaultValue={account?.openingDate ?? session.today}
        />
        <TextField name="bank" label={t('bankName')} defaultValue={account?.bank} />
        <TextField
          name="maskedNumber"
          label={t('maskedNumber')}
          defaultValue={account?.maskedNumber}
        />
        <TextField name="note" label={t('note')} multiline defaultValue={account?.note} />
      </FieldGroup>
      <p className="text-sm text-muted-foreground">{t('accountNote')}</p>
    </RegistryDialog>
  );
}

export function AccountsPage() {
  const session = useFinance();
  const t = useTranslations('Finance');
  const mode = useDisplayMode();
  if (!session.ready) return <LoadingState label={t('loading')} />;
  const View = mode === 'Lite' ? LiteAccountsPage : Accounts;
  return <View key={session.company.id} session={session} />;
}

function Accounts({ session }: { session: FinanceSession }) {
  const t = useTranslations('Finance');
  const nav = useTranslations('Navigation');
  const shell = useTranslations('Shell');
  const companies = useTranslations('Companies');
  const labels = useFinanceLabels();
  const { money, date } = useFinanceFormat();
  const { workspace, company, today } = session;
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('all');
  const markSaved = () => {
    setError('');
    setNotice(t('saved'));
  };
  const balances = accountBalances(workspace, today);
  const accounts = workspace.state.accounts.filter(
    (row) => status === 'all' || row.archived === (status === 'archived'),
  );
  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader
        title={nav('banking')}
        description={company.name}
        actions={<AccountEditor session={session} onSaved={markSaved} />}
      />
      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}
      {error && <FormError>{error}</FormError>}
      <div className="max-w-56">
        <ChoiceField
          label={t('status')}
          value={status}
          options={choices(['all', 'active', 'archived'] as const, t)}
          onChange={(event) => setStatus(event.target.value)}
        />
      </div>
      {!accounts.length && <EmptyState title={t('empty')} />}
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {accounts.map((account) => {
          const name = labels.account(account.id, account.name);
          return (
            <Card key={account.id} className="grid min-w-0 content-start gap-3">
              <SectionHeader
                title={name}
                actions={<StatusBadge>{t(account.archived ? 'archived' : 'active')}</StatusBadge>}
              />
              <p className="text-sm text-muted-foreground">
                {t(account.type)} · {account.currency}
                {account.maskedNumber && ' · ' + account.maskedNumber}
              </p>
              <div className="grid gap-1">
                <span className="text-xs text-muted-foreground">{t('balance')}</span>
                <strong className="text-xl break-all tabular-nums">
                  {money(balances.get(account.id) ?? 0n, account.currency)}
                </strong>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={'/transactions?account=' + encodeURIComponent(account.id)}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-primary"
                >
                  {nav('transactions')}
                </Link>
                <Dialog
                  responsive
                  trigger={<Button variant="ghost">{t('details')}</Button>}
                  title={name}
                  description={company.name}
                  closeLabel={shell('close')}
                >
                  <DetailList
                    rows={[
                      [t('bankName'), account.bank || t('none')],
                      [t('maskedNumber'), account.maskedNumber || t('none')],
                      [t('openingAmount'), account.openingAmount + ' ' + account.currency],
                      [t('openingDate'), date(account.openingDate)],
                      [t('note'), account.note || t('none')],
                    ]}
                  />
                  {account.id !== 'unassigned' && (
                    <div className="flex flex-wrap gap-2">
                      <AccountEditor
                        account={account}
                        label={name}
                        session={session}
                        onSaved={markSaved}
                      />
                      <Button
                        variant="outline"
                        onClick={async () => {
                          const result = await session.save({
                            entity: 'accounts',
                            value: { ...account, name, archived: !account.archived },
                          });
                          if (result)
                            setError(t(result === 'duplicate' ? 'duplicateNumber' : result));
                          else markSaved();
                        }}
                      >
                        {t(account.archived ? 'restore' : 'archive')}
                      </Button>
                    </div>
                  )}
                  <AuditHistory
                    events={workspace.state.audit.filter(({ entityId }) => entityId === account.id)}
                  />
                </Dialog>
              </div>
            </Card>
          );
        })}
      </div>
      <Card className="grid gap-3">
        <SectionHeader
          title={t('registrations')}
          actions={
            <RegistryDialog
              session={session}
              title={t('newRegistration')}
              trigger={<Button variant="outline">{t('newRegistration')}</Button>}
              onSaved={markSaved}
              command={(data) => ({
                entity: 'registrations',
                value: {
                  id: crypto.randomUUID(),
                  companyId: company.id,
                  name: fieldText(data, 'name'),
                  jurisdiction: fieldText(data, 'jurisdiction'),
                },
              })}
            >
              <TextField name="name" label={t('registrationName')} required />
              <ChoiceField
                name="jurisdiction"
                label={t('jurisdiction')}
                options={choices(jurisdictions, companies)}
              />
            </RegistryDialog>
          }
        />
        <ul className="grid gap-2 text-sm">
          {workspace.state.registrations.map((item) => (
            <li key={item.id}>
              {labels.registration(item)}
              {item.name && ' · ' + companies(item.jurisdiction)}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
