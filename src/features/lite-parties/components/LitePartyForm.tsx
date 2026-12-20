'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Input, Textarea } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { partyRoles, type Counterparty } from '@/domain/finance/model';
import { TextField } from '@/features/finance/components/FinanceFields';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';
import { ChoiceChips } from '@/features/lite-operations/components/ChoiceChips';

export function LitePartyForm({
  session,
  registrationId,
  party,
  onDirty,
  onSaved,
}: {
  session: FinanceSession;
  registrationId: string;
  party?: Counterparty;
  onDirty: (dirty: boolean) => void;
  onSaved: (id: string) => void;
}) {
  const t = useTranslations('LiteParties');
  const finance = useTranslations('Finance');
  const entry = useTranslations('LiteOperations');
  const { workspace, company, save } = session;
  const formId = useId();
  const busy = useRef(false);
  const [id] = useState(() => party?.id ?? crypto.randomUUID());
  const [name, setName] = useState(party?.name ?? '');
  const [role, setRole] = useState<Counterparty['role']>(party?.role ?? 'customer');
  const [phone, setPhone] = useState(party?.phone ?? '');
  const [email, setEmail] = useState(party?.email ?? '');
  const [taxId, setTaxId] = useState(party?.taxId ?? '');
  const [note, setNote] = useState(party?.note ?? '');
  const [problem, setProblem] = useState<'name' | 'email'>();
  const [error, setError] = useState<FinanceError>();
  const registration = workspace.state.registrations.find((row) => row.id === registrationId);
  if (!registration) return <FormError>{finance('denied')}</FormError>;
  const jurisdiction = party?.jurisdiction ?? registration.jurisdiction;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const invalid = !name.trim()
      ? 'name'
      : email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())
        ? 'email'
        : undefined;
    setProblem(invalid);
    if (invalid) return;
    const confirmed =
      event.nativeEvent instanceof SubmitEvent &&
      event.nativeEvent.submitter instanceof HTMLButtonElement &&
      event.nativeEvent.submitter.value === 'duplicate';
    busy.current = true;
    const result = await save({
      entity: 'parties',
      allowDuplicate: confirmed,
      value: {
        registration: '',
        address: '',
        contact: '',
        bankDetails: '',
        documentIds: [],
        archived: false,
        // Fields edited in Pro are kept as they are.
        ...party,
        id,
        companyId: company.id,
        registrationId: party ? party.registrationId : registrationId,
        jurisdiction,
        type: party?.type ?? 'organization',
        name: name.trim(),
        role,
        phone: phone.trim(),
        email: email.trim(),
        taxId: taxId.trim(),
        note: note.trim(),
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
            name="partyName"
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </FormField>
      <ChoiceChips
        legend={t('role')}
        name="role"
        value={role}
        options={partyRoles.map((value) => ({ value, label: finance(value) }))}
        onValueChange={(value) => {
          const next = partyRoles.find((item) => item === value);
          if (next) setRole(next);
        }}
      />
      <TextField
        label={finance('phone') + ' · ' + entry('optional')}
        name="phone"
        type="tel"
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
      />
      <FormField
        id={formId + '-email'}
        label={finance('email') + ' · ' + entry('optional')}
        error={problem === 'email' ? t('errors.email') : undefined}
      >
        {(field) => (
          <Input
            {...field}
            name="email"
            type="email"
            maxLength={200}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </FormField>
      <details className="rounded-md border border-border p-3">
        <summary className="min-h-6 cursor-pointer text-sm font-semibold">{entry('more')}</summary>
        <div className="mt-3 grid gap-4">
          <TextField
            label={finance('taxId')}
            name="taxId"
            value={taxId}
            onChange={(event) => setTaxId(event.target.value)}
          />
          <FormField id={formId + '-note'} label={finance('note')}>
            {(field) => (
              <Textarea
                {...field}
                name="note"
                maxLength={2000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </FormField>
        </div>
      </details>
      {error && (
        <FormError>{finance(error === 'duplicate' ? 'possibleDuplicate' : error)}</FormError>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" className="flex-1">
          {t('save')}
        </Button>
        {error === 'duplicate' && (
          <Button type="submit" size="lg" value="duplicate" variant="outline">
            {finance('saveDuplicate')}
          </Button>
        )}
      </div>
    </form>
  );
}
