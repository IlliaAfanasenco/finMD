'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Input } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { accountTypes, type FinancialAccount } from '@/domain/finance/model';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { TextField } from '@/features/finance/components/FinanceFields';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';
import { ChoiceChips } from '@/features/lite-operations/components/ChoiceChips';
import { maskNumber, readBalance } from '../lite-accounts';

export function LiteAccountForm({
  session,
  registrationId,
  account,
  label,
  onDirty,
  onSaved,
}: {
  session: FinanceSession;
  registrationId: string;
  account?: FinancialAccount;
  // Displayed name of a sample account that has no stored name yet.
  label?: string;
  onDirty: (dirty: boolean) => void;
  onSaved: (id: string) => void;
}) {
  const t = useTranslations('LiteAccounts');
  const finance = useTranslations('Finance');
  const entry = useTranslations('LiteOperations');
  const { workspace, company, today, save } = session;
  const formId = useId();
  const busy = useRef(false);
  const [id] = useState(() => account?.id ?? crypto.randomUUID());
  const [name, setName] = useState(label ?? account?.name ?? '');
  const [type, setType] = useState<FinancialAccount['type']>(account?.type ?? 'bank');
  const [amount, setAmount] = useState(account?.openingAmount.replace('.', entry('decimal')) ?? '');
  const [date, setDate] = useState(account?.openingDate ?? today);
  const [digits, setDigits] = useState(account?.maskedNumber ?? '');
  const [bank, setBank] = useState(account?.bank ?? '');
  const [problem, setProblem] = useState<'name' | 'amount' | 'number'>();
  const [error, setError] = useState<FinanceError>();
  const registration = workspace.state.registrations.find((row) => row.id === registrationId);
  if (!registration) return <FormError>{finance('denied')}</FormError>;
  const currency = account?.currency ?? currencyByJurisdiction[registration.jurisdiction];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const openingAmount = readBalance(amount);
    const maskedNumber = maskNumber(digits);
    const invalid = !name.trim()
      ? 'name'
      : openingAmount === undefined
        ? 'amount'
        : maskedNumber === undefined
          ? 'number'
          : undefined;
    setProblem(invalid);
    if (invalid || openingAmount === undefined || maskedNumber === undefined) return;
    busy.current = true;
    const result = await save({
      entity: 'accounts',
      value: {
        id,
        companyId: company.id,
        registrationId: account ? account.registrationId : registrationId,
        name: name.trim(),
        type,
        currency,
        bank: bank.trim(),
        maskedNumber,
        openingAmount,
        openingDate: date,
        note: account?.note ?? '',
        archived: account?.archived ?? false,
      },
    });
    busy.current = false;
    setError(result);
    if (result) return;
    onDirty(false);
    onSaved(id);
  }

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={submit}
      onChange={() => {
        onDirty(true);
        setProblem(undefined);
        setError(undefined);
      }}
    >
      <FormField
        id={formId + '-name'}
        label={t('name')}
        error={problem === 'name' ? t('errors.name') : undefined}
      >
        {(field) => (
          <Input
            {...field}
            name="accountName"
            maxLength={200}
            placeholder={t('namePlaceholder')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </FormField>
      <ChoiceChips
        legend={t('type')}
        name="type"
        value={type}
        options={accountTypes.map((value) => ({ value, label: finance(value) }))}
        onValueChange={(value) => {
          const next = accountTypes.find((item) => item === value);
          if (next) setType(next);
        }}
      />
      <FormField
        id={formId + '-amount'}
        label={t(account ? 'openingAmount' : 'currentAmount') + ' · ' + currency}
        description={t('amountHint')}
        error={problem === 'amount' ? t('errors.amount') : undefined}
      >
        {(field) => (
          <Input
            {...field}
            name="openingAmount"
            inputMode="decimal"
            autoComplete="off"
            maxLength={24}
            placeholder={entry('amountPlaceholder')}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="min-h-14 text-2xl font-bold tabular-nums sm:text-2xl"
          />
        )}
      </FormField>
      <details
        className="rounded-md border border-border p-3"
        open={Boolean(account) || problem === 'number' || undefined}
      >
        <summary className="min-h-6 cursor-pointer text-sm font-semibold">{entry('more')}</summary>
        <div className="mt-3 grid gap-4">
          <TextField
            label={finance('openingDate')}
            name="openingDate"
            type="date"
            max={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <TextField
            label={finance('bankName')}
            name="bank"
            value={bank}
            onChange={(event) => setBank(event.target.value)}
          />
          <FormField
            id={formId + '-number'}
            label={t('lastDigits')}
            error={problem === 'number' ? t('errors.number') : undefined}
          >
            {(field) => (
              <Input
                {...field}
                name="digits"
                inputMode="numeric"
                autoComplete="off"
                maxLength={40}
                value={digits}
                onChange={(event) => setDigits(event.target.value)}
              />
            )}
          </FormField>
        </div>
      </details>
      {error && <FormError>{finance(error)}</FormError>}
      <Button type="submit" size="lg">
        {t('save')}
      </Button>
    </form>
  );
}
