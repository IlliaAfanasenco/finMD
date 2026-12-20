'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Input } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Overlays';
import { accountTypes, partyRoles } from '@/domain/finance/model';
import { minor } from '@/domain/finance/money';
import { maskNumber, readBalance } from '@/features/lite-accounts/lite-accounts';
import { ChoiceChips } from '@/features/lite-operations/components/ChoiceChips';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';
import type { Lookups, Overview } from '@/server/finance/journal-contracts';
import { defaultOpeningDate, holdsMoney } from '../accounts';
import { ApiError, getJson, sendJson, useLoad } from '../api';
import { body, financeAction, financeUrl, type Context } from '../types';
import { Pending, useErrorText } from './Messages';

export type Directory = 'accounts' | 'counterparties' | 'categories';
type Card_ = Record<string, unknown> & { id: string; name: string; version: number };
type Row = {
  id: string;
  name: string;
  detail: string;
  amount: string;
  archived: boolean;
  // Set when archiving would take money out of the total.
  held?: string;
};

export function Directories({
  context,
  resource,
  onChanged,
}: {
  context: Context;
  resource: Directory;
  onChanged: () => void;
}) {
  const t = useTranslations('ServerApp');
  const finance = useTranslations('Finance');
  const lite = useTranslations('LiteOperations');
  const { money } = useFinanceFormat();
  const { scope, can, onExpired, pro } = context;
  const accounts = resource === 'accounts';
  const overview = useLoad<Overview>(
    accounts ? financeUrl(scope, 'overview') : undefined,
    onExpired,
  );
  const lookups = useLoad<Lookups>(accounts ? undefined : financeUrl(scope, 'lookups'), onExpired);
  const source = accounts ? overview : lookups;
  const [panel, setPanel] = useState<{ id?: string }>();
  const [changes, setChanges] = useState(0);
  const guard = useLeaveGuard();
  const reload = source.reload;
  useEffect(() => {
    if (changes) reload();
  }, [changes, reload]);

  let rows: Row[] | undefined;
  if (accounts && overview.data) {
    const { currency } = overview.data;
    rows = overview.data.accounts.map((row) => ({
      id: row.id,
      name: row.name,
      archived: row.archived,
      detail: [
        finance(accountTypes.find((type) => type === row.type) ?? 'otherAccount'),
        row.bank,
        row.maskedNumber,
        ...(pro ? [t('fields.opening') + ' ' + money(minor(row.openingAmount), currency)] : []),
      ]
        .filter(Boolean)
        .join(' · '),
      amount: money(minor(row.balance), currency),
      held: holdsMoney(row.balance) ? money(minor(row.balance), currency) : undefined,
    }));
  } else if (resource === 'counterparties' && lookups.data) {
    rows = lookups.data.counterparties.map((row) => ({
      id: row.id,
      name: row.name,
      archived: row.archived,
      detail: finance(partyRoles.find((role) => role === row.role) ?? 'both'),
      amount: '',
    }));
  } else if (resource === 'categories' && lookups.data) {
    rows = lookups.data.categories.map((row) => ({
      id: row.id,
      name: row.name,
      archived: row.archived,
      detail: t(`types.${row.direction}`),
      amount: '',
    }));
  }
  if (!rows) return <Pending error={source.error} retry={source.reload} />;
  const active = rows.filter((row) => !row.archived);
  const archived = rows.filter((row) => row.archived);
  function close() {
    guard.reset();
    setPanel(undefined);
  }
  function done() {
    close();
    setChanges((value) => value + 1);
    onChanged();
  }
  const list = (items: Row[]) => (
    <ul className="divide-y divide-border">
      {items.map((row) => (
        <LiteRow
          key={row.id}
          onSelect={() => setPanel({ id: row.id })}
          title={row.name}
          detail={row.detail}
          amount={row.amount}
          badge={row.archived ? <Badge>{finance('archived')}</Badge> : undefined}
        />
      ))}
    </ul>
  );
  const selected = rows.find((row) => row.id === panel?.id);
  return (
    <div className="grid gap-4">
      {can('finance.create') && (
        <Button size="lg" className="sm:w-fit" onClick={() => setPanel({})}>
          {t(`add.${resource}`)}
        </Button>
      )}
      <Card>{active.length ? list(active) : <EmptyState title={t(`empty.${resource}`)} />}</Card>
      {archived.length > 0 && (
        <details className="rounded-lg border border-border bg-card p-4">
          <summary className="min-h-8 cursor-pointer font-semibold">
            {t('archived', { count: archived.length })}
          </summary>
          {list(archived)}
        </details>
      )}
      <Dialog
        responsive
        open={Boolean(panel)}
        onOpenChange={(open) => {
          if (!open && guard.mayClose()) close();
        }}
        title={panel?.id ? (selected?.name ?? '') : t(`add.${resource}`)}
        description={t(`nav.${resource}`)}
        closeLabel={lite('leave.close')}
      >
        {guard.asking && <LeaveNotice onStay={guard.stay} onLeave={close} />}
        {panel && (
          <Editor
            context={context}
            resource={resource}
            id={panel.id}
            archived={selected?.archived}
            today={overview.data?.today}
            held={selected?.held}
            onDirty={guard.setDirty}
            onDone={done}
          />
        )}
      </Dialog>
    </div>
  );
}

function Editor(props: {
  context: Context;
  resource: Directory;
  id?: string;
  archived?: boolean;
  today?: string;
  held?: string;
  onDirty: (dirty: boolean) => void;
  onDone: () => void;
}) {
  const { context, resource, id } = props;
  const [card, setCard] = useState<Card_>();
  const [error, setError] = useState<ApiError>();
  const [attempt, setAttempt] = useState(0);
  const url = id ? financeUrl(context.scope, resource + '/' + id) : undefined;
  const onExpired = context.onExpired;
  useEffect(() => {
    if (!url) return;
    let active = true;
    getJson<Card_>(url)
      .then((value) => active && setCard(value))
      .catch((failure: unknown) => {
        if (!active) return;
        const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
        if (known.status === 401) onExpired();
        setError(known);
      });
    return () => {
      active = false;
    };
  }, [url, attempt, onExpired]);
  if (id && !card) return <Pending error={error} retry={() => setAttempt(attempt + 1)} />;
  return <EditorFields {...props} card={card} />;
}

function EditorFields({
  context,
  resource,
  card,
  archived,
  today,
  held,
  onDirty,
  onDone,
}: Parameters<typeof Editor>[0] & { card?: Card_ }) {
  const t = useTranslations('ServerApp');
  const finance = useTranslations('Finance');
  const account = useTranslations('LiteAccounts');
  const entry = useTranslations('LiteOperations');
  const errorText = useErrorText();
  const { scope, can, onExpired } = context;
  const formId = useId();
  const busy = useRef(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const text = (name: string) => (typeof card?.[name] === 'string' ? (card[name] as string) : '');
  const [values, setValues] = useState(() => ({
    name: card?.name ?? '',
    type: text('type') || 'bank',
    role: text('role') || 'customer',
    direction: text('direction') || 'expense',
    openingAmount: text('openingAmount').replace('.', entry('decimal')),
    openingDate: text('openingDate') || (today ? defaultOpeningDate(today) : ''),
    digits: text('maskedNumber'),
    bank: text('bank'),
    phone: text('phone'),
    email: text('email'),
    taxId: text('taxId'),
  }));
  const [problem, setProblem] = useState<'name' | 'amount' | 'number' | 'email'>();
  const [error, setError] = useState<ApiError>();
  const [confirmArchive, setConfirmArchive] = useState(false);
  const set = (name: keyof typeof values) => (value: string) =>
    setValues((current) => ({ ...current, [name]: value }));
  const editable = !archived && can(card ? 'finance.update' : 'finance.create');

  function data(allowDuplicate: boolean) {
    if (resource === 'categories') return { name: values.name.trim(), direction: values.direction };
    if (resource === 'counterparties')
      return {
        name: values.name.trim(),
        role: values.role,
        type: text('type') || 'organization',
        registration: text('registration'),
        taxId: values.taxId.trim(),
        address: text('address'),
        email: values.email.trim(),
        phone: values.phone.trim(),
        contact: text('contact'),
        bankDetails: text('bankDetails'),
        note: text('note'),
        allowDuplicate,
      };
    return {
      name: values.name.trim(),
      type: values.type,
      currency: scope.jurisdiction === 'PMR' ? 'PRB' : 'MDL',
      bank: values.bank.trim(),
      maskedNumber: maskNumber(values.digits),
      note: text('note'),
      openingDate: values.openingDate,
      openingAmount: readBalance(values.openingAmount),
      source: text('source') || 'manual',
    };
  }

  async function send(path: string, payload: object, method = 'POST') {
    if (busy.current) return;
    busy.current = true;
    setError(undefined);
    try {
      await sendJson(financeAction(scope, path), { ...body(scope), ...payload }, key, method);
      onDirty(false);
      onDone();
    } catch (failure) {
      const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
      if (known.status === 401) onExpired();
      // A rejected command was not applied, so a corrected one gets its own key.
      if (known.status >= 400 && known.status < 500) setKey(crypto.randomUUID());
      setError(known);
    } finally {
      busy.current = false;
    }
  }

  const archive = () =>
    void send(`${resource}/${card?.id}/archive`, { expectedVersion: card?.version });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = !values.name.trim()
      ? 'name'
      : resource === 'accounts' && readBalance(values.openingAmount) === undefined
        ? 'amount'
        : resource === 'accounts' && maskNumber(values.digits) === undefined
          ? 'number'
          : resource === 'counterparties' &&
              values.email.trim() &&
              !/^\S+@\S+\.\S+$/.test(values.email.trim())
            ? 'email'
            : undefined;
    setProblem(invalid);
    if (invalid) return;
    const confirmed =
      event.nativeEvent instanceof SubmitEvent &&
      event.nativeEvent.submitter instanceof HTMLButtonElement &&
      event.nativeEvent.submitter.value === 'duplicate';
    void send(
      card ? resource + '/' + card.id : resource,
      { data: data(confirmed), ...(card ? { expectedVersion: card.version } : {}) },
      card ? 'PATCH' : 'POST',
    );
  }

  const field = (
    name: keyof typeof values,
    label: string,
    extra: React.ComponentProps<typeof Input> = {},
    message?: string,
  ) => (
    <FormField id={formId + '-' + name} label={label} error={message}>
      {(props) => (
        <Input
          {...props}
          name={name}
          maxLength={200}
          disabled={!editable}
          value={values[name]}
          onChange={(event) => set(name)(event.target.value)}
          {...extra}
        />
      )}
    </FormField>
  );

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={submit}
      onChange={() => {
        onDirty(true);
        setProblem(undefined);
        setError(undefined);
      }}
    >
      {field(
        'name',
        resource === 'counterparties' ? t('fields.partyName') : t('fields.name'),
        {},
        problem === 'name' ? account('errors.name') : undefined,
      )}
      {resource === 'categories' && editable && (
        <ChoiceChips
          legend={t('fields.type')}
          name="direction"
          value={values.direction}
          options={(['income', 'expense'] as const).map((value) => ({
            value,
            label: t(`types.${value}`),
          }))}
          onValueChange={set('direction')}
        />
      )}
      {resource === 'counterparties' && (
        <>
          {editable && (
            <ChoiceChips
              legend={finance('role')}
              name="role"
              value={values.role}
              options={partyRoles.map((value) => ({ value, label: finance(value) }))}
              onValueChange={set('role')}
            />
          )}
          {field('phone', finance('phone'), { type: 'tel' })}
          {field(
            'email',
            finance('email'),
            { type: 'email' },
            problem === 'email' ? t('errors.email') : undefined,
          )}
          {field('taxId', finance('taxId'))}
        </>
      )}
      {resource === 'accounts' && (
        <>
          {editable && (
            <ChoiceChips
              legend={account('type')}
              name="type"
              value={values.type}
              options={accountTypes.map((value) => ({ value, label: finance(value) }))}
              onValueChange={set('type')}
            />
          )}
          {field(
            'openingAmount',
            account('openingAmount'),
            { inputMode: 'decimal', placeholder: entry('amountPlaceholder') },
            problem === 'amount' ? account('errors.amount') : undefined,
          )}
          {field('openingDate', finance('openingDate'), { type: 'date', max: today })}
          {editable && <p className="text-sm text-muted-foreground">{t('openingHint')}</p>}
          {field('bank', finance('bankName'))}
          {field(
            'digits',
            account('lastDigits'),
            { inputMode: 'numeric' },
            problem === 'number' ? account('errors.number') : undefined,
          )}
        </>
      )}
      {error && <FormError>{errorText(error)}</FormError>}
      {confirmArchive && held && (
        <div role="alert" className="grid gap-2 rounded-md border border-destructive p-3">
          <p className="text-sm">{t('archiveHeld.warning', { amount: held })}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" onClick={archive}>
              {t('archiveHeld.confirm')}
            </Button>
            <Button variant="outline" onClick={() => setConfirmArchive(false)}>
              {t('archiveHeld.keep')}
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {editable && (
          <Button type="submit" size="lg" className="flex-1">
            {t('actions.save')}
          </Button>
        )}
        {editable && error?.code === 'duplicate' && (
          <Button type="submit" size="lg" value="duplicate" variant="outline">
            {finance('saveDuplicate')}
          </Button>
        )}
        {card && !archived && can('finance.update') && can('finance.archive') && (
          <Button variant="outline" onClick={held ? () => setConfirmArchive(true) : archive}>
            {finance('archive')}
          </Button>
        )}
      </div>
      {archived && <p className="text-sm text-muted-foreground">{t('archivedHint')}</p>}
    </form>
  );
}
