'use client';

import { useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Input } from '@/components/forms/Controls';
import { Checkbox, FormError, FormField } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ApiError, sendJson } from '../api';
import { useErrorText } from './Messages';

export function Onboarding({
  onCreated,
  onSignIn,
  onCancel,
}: {
  onCreated: (companyId: string) => void;
  onSignIn: () => void;
  onCancel?: () => void;
}) {
  const t = useTranslations('ServerApp');
  const companies = useTranslations('Companies');
  const errorText = useErrorText();
  const locale = useLocale();
  // Stable identifiers make a repeated submission return the same company.
  const [ids] = useState(() => ({
    companyId: crypto.randomUUID(),
    organizationId: crypto.randomUUID(),
  }));
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<('PMR' | 'MOLDOVA')[]>(['PMR']);
  const [problem, setProblem] = useState<'name' | 'jurisdiction'>();
  const [error, setError] = useState<ApiError>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = !name.trim() ? 'name' : !chosen.length ? 'jurisdiction' : undefined;
    setProblem(invalid);
    if (invalid || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await sendJson('/api/workspace', {
        ...ids,
        name: name.trim(),
        jurisdictions: chosen,
        language: locale,
      });
      onCreated(ids.companyId);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure : new ApiError(0, 'network'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto grid w-full max-w-lg gap-4">
      <h2 className="text-section font-semibold">{t('onboarding.title')}</h2>
      <p className="text-sm text-muted-foreground">{t('onboarding.hint')}</p>
      <form noValidate className="grid gap-4" onSubmit={submit}>
        <FormField
          id="company-name"
          label={t('onboarding.name')}
          error={problem === 'name' ? t('onboarding.nameError') : undefined}
        >
          {(props) => (
            <Input
              {...props}
              name="company"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </FormField>
        <fieldset className="grid gap-1">
          <legend className="text-sm font-semibold">{t('onboarding.where')}</legend>
          {(['PMR', 'MOLDOVA'] as const).map((value) => (
            <Checkbox
              key={value}
              label={companies(value === 'PMR' ? 'pmr' : 'moldova')}
              checked={chosen.includes(value)}
              onChange={(event) =>
                setChosen((current) =>
                  event.target.checked
                    ? [...current, value]
                    : current.filter((item) => item !== value),
                )
              }
            />
          ))}
          {problem === 'jurisdiction' && <FormError>{t('onboarding.whereError')}</FormError>}
        </fieldset>
        {error?.status === 401 ? (
          <div className="grid gap-2">
            <FormError>{t('onboarding.signInAgain')}</FormError>
            <Button variant="outline" onClick={onSignIn}>
              {t('signIn')}
            </Button>
          </div>
        ) : (
          error && <FormError>{errorText(error)}</FormError>
        )}
        <Button type="submit" size="lg" disabled={busy}>
          {t('onboarding.create')}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('onboarding.cancel')}
          </Button>
        )}
      </form>
    </Card>
  );
}
