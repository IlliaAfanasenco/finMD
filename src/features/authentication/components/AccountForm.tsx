'use client';
import { useId, useRef, useState, type ReactNode, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/forms/Controls';

type CopyKey = keyof typeof import('../../../../messages/en.json').Authentication;
export function Field({
  name,
  type = 'text',
  autoComplete,
  defaultValue,
}: {
  name: CopyKey;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
}) {
  const t = useTranslations('Authentication');
  const id = useId();
  return (
    <label htmlFor={id} className="grid gap-1 text-sm font-medium">
      {t(name)}
      <Input
        id={id}
        name={name}
        type={type}
        required
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        maxLength={name === 'name' ? 100 : type === 'email' ? 254 : 128}
        minLength={autoComplete === 'new-password' ? 15 : undefined}
        aria-describedby={
          autoComplete === 'new-password' && name === 'password' ? id + '-hint' : undefined
        }
      />
      {autoComplete === 'new-password' && name === 'password' && (
        <small id={id + '-hint'} className="text-muted-foreground">
          {t('passwordHint')}
        </small>
      )}
    </label>
  );
}
export function Preference({
  name,
  options,
  value,
}: {
  name: CopyKey;
  options: readonly CopyKey[];
  value: string;
}) {
  const t = useTranslations('Authentication');
  return (
    <label className="grid gap-1 text-sm font-medium">
      {t(name)}
      <Select name={name} defaultValue={value}>
        {options.map((option) => (
          <option key={option} value={option}>
            {t(option)}
          </option>
        ))}
      </Select>
    </label>
  );
}

export function AccountForm({
  action,
  children,
  onDone,
  token,
  sessionId,
  secondary = false,
}: {
  action: CopyKey;
  children?: ReactNode;
  onDone?: () => void;
  token?: string;
  sessionId?: string;
  secondary?: boolean;
}) {
  const t = useTranslations('Authentication');
  const locale = useLocale();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<CopyKey | ''>('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if ('confirmation' in data && data.confirmation !== data.password) {
      setMessage('mismatch');
      return;
    }
    locked.current = true;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/account/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, token, sessionId }),
        cache: 'no-store',
        redirect: 'error',
      });
      if (!response.ok) {
        const error: unknown = await response.json();
        const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
        setMessage(
          code === 'limited' || code === 'invalid' || code === 'denied' || code === 'expired'
            ? code
            : 'unavailable',
        );
        return;
      }
      if (action === 'sign-in') {
        window.location.replace('/' + locale + '/dashboard');
        return;
      }
      if (onDone) {
        onDone();
        return;
      }
      if (action !== 'settings') form.reset();
      setMessage(
        ['forgot-password', 'resend', 'sign-up'].includes(action) ? 'checkMail' : 'success',
      );
    } catch {
      setMessage('unavailable');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      method="post"
      action={'/api/account/' + action}
      onSubmit={submit}
      className="grid gap-4"
      aria-busy={busy}
    >
      {children}
      <Button variant={secondary ? 'outline' : 'primary'} disabled={busy} type="submit">
        {t(busy ? 'working' : action)}
      </Button>
      <div role="status" aria-live="polite" className={message ? 'text-sm font-medium' : ''}>
        {message && t(message)}
      </div>
    </form>
  );
}
