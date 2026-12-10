'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useFinance } from '@/features/finance/use-finance';
import { runAccessCommand } from '../access-session';

export function AccessDenied({
  title = 'denied',
  requestScope = true,
}: {
  title?: 'denied' | 'noCompany' | 'noRegistration' | 'suspended' | 'expired' | 'pending';
  requestScope?: boolean;
}) {
  const t = useTranslations('Access');
  const session = useFinance();
  const [submitted, setSubmitted] = useState(false);
  return (
    <Card className="grid justify-items-start gap-3">
      <h1 className="text-xl font-semibold">{t(title)}</h1>
      <p className="text-sm text-muted-foreground">{t('deniedDescription')}</p>
      {requestScope &&
        (submitted ? (
          <p role="status">{t('requestPending')}</p>
        ) : (
          <Button
            variant="outline"
            onClick={() => {
              const error = runAccessCommand(session.directory, session.access.userId, {
                type: 'request',
                scope: session.company.id ? session.target() : { kind: 'platform' },
              });
              setSubmitted(!error || error === 'invalid');
            }}
          >
            {t('request')}
          </Button>
        ))}
    </Card>
  );
}
