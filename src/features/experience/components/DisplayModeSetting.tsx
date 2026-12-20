'use client';

import { useContext, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FormError, RadioGroup } from '@/components/forms/Fields';
import { displayModes } from '@/config/navigation';
import { AccountContext, useDisplayMode, useSaveDisplayMode } from '../display-mode';

export function DisplayModeSetting() {
  const t = useTranslations('Experience');
  const mode = useDisplayMode();
  const save = useSaveDisplayMode();
  const account = useContext(AccountContext);
  const [feedback, setFeedback] = useState<'saved' | 'failed'>();
  return (
    <div className="grid gap-2 border-t border-border pt-4">
      <RadioGroup
        label={t('label')}
        name="displayMode"
        options={displayModes.map((value) => ({ value, label: t(value) }))}
        value={mode}
        onValueChange={(value) => {
          const next = displayModes.find((item) => item === value);
          if (next) void save(next).then((saved) => setFeedback(saved ? 'saved' : 'failed'));
        }}
      />
      <p className="text-sm text-muted-foreground">{t(`description.${mode}`)}</p>
      <p className="text-xs text-muted-foreground">{t(account ? 'accountScope' : 'scope')}</p>
      {feedback === 'failed' && <FormError>{t('failed')}</FormError>}
      <p role="status" className="text-sm text-success">
        {feedback === 'saved' ? t('saved') : ''}
      </p>
    </div>
  );
}
