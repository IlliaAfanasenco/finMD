'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/ui/Headers';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useFinance } from '@/features/finance/use-finance';
import { invitationService } from '@/domain/access/management';
import { runAccessCommand } from '../access-session';
import { RoleSwitcher } from './RoleSwitcher';

export function AccessPage() {
  const t = useTranslations('Access');
  const session = useFinance();
  const [feedback, setFeedback] = useState<'denied' | 'invalid' | 'lastOwner' | 'saved'>();
  const invitations = session.access.state.invitations.filter(
    ({ email }) => email === session.access.profile?.email,
  );
  return (
    <div className="grid gap-4">
      <PageHeader title={t('switcher')} description={t('demoDescription')} />
      <Card>
        <RoleSwitcher />
      </Card>
      {invitations.length > 0 && (
        <Card className="grid gap-3">
          <h2 className="font-semibold">{t('invitations')}</h2>
          {invitations.map((row) => {
            const status = invitationService.status(row, session.access.timestamp);
            const company = session.directory.companies.find(({ id }) => id === row.companyId);
            return (
              <div key={row.id} className="grid justify-items-start gap-2">
                <p>
                  {company?.name} · {t(status)}
                </p>
                {row.message && <p className="text-sm wrap-anywhere">{row.message}</p>}
                {status === 'pending' && (
                  <Button
                    onClick={() =>
                      setFeedback(
                        runAccessCommand(session.directory, session.access.userId, {
                          type: 'accept',
                          companyId: row.companyId,
                          id: row.id,
                        }) ?? 'saved',
                      )
                    }
                  >
                    {t('accept')}
                  </Button>
                )}
              </div>
            );
          })}
          {feedback && <p role="status">{t(feedback)}</p>}
        </Card>
      )}
    </div>
  );
}
