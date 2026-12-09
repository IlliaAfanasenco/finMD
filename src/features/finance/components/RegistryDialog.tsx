'use client';

import { useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Overlays';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';

type Command = Parameters<FinanceSession['save']>[0];

export function RegistryDialog({
  session,
  title,
  trigger,
  children,
  command,
  allowDuplicates,
  onSaved,
  initialOpen = false,
}: {
  session: FinanceSession;
  title: string;
  trigger: ReactElement;
  children: ReactNode;
  command: (data: FormData) => Command;
  allowDuplicates?: boolean;
  onSaved?: () => void;
  initialOpen?: boolean;
}) {
  const t = useTranslations('Finance');
  const shell = useTranslations('Shell');
  const [open, setOpen] = useState(initialOpen);
  const [error, setError] = useState<FinanceError>();
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const confirming =
      event.nativeEvent instanceof SubmitEvent &&
      event.nativeEvent.submitter instanceof HTMLButtonElement &&
      event.nativeEvent.submitter.value === 'duplicate';
    setBusy(true);
    const result = await session.save({
      ...command(new FormData(event.currentTarget)),
      allowDuplicate: confirming,
    });
    setBusy(false);
    setError(result);
    if (!result) {
      setOpen(false);
      onSaved?.();
    }
  }
  return (
    <Dialog
      responsive
      title={title}
      description={session.company.name}
      closeLabel={shell('close')}
      trigger={trigger}
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setError(undefined);
      }}
    >
      <form className="grid gap-4" onSubmit={submit}>
        {children}
        {error && (
          <FormError>
            {t(
              error === 'duplicate'
                ? allowDuplicates
                  ? 'possibleDuplicate'
                  : 'duplicateNumber'
                : error,
            )}
          </FormError>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {t('save')}
          </Button>
          {allowDuplicates && error === 'duplicate' && (
            <Button type="submit" value="duplicate" variant="outline" disabled={busy}>
              {t('saveDuplicate')}
            </Button>
          )}
          <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
