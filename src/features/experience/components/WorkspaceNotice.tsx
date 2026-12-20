'use client';

import { useContext, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AccountContext, useSaveDisplayMode } from '../display-mode';

const action = 'ms-2 inline-flex min-h-8 items-center font-semibold text-primary underline';

// Says whose data the demo screens show and leads to the server data.
export function WorkspaceNotice() {
  const t = useTranslations('AccountShell');
  const shell = useTranslations('Shell');
  const experience = useTranslations('Experience');
  const locale = useLocale();
  const account = useContext(AccountContext);
  const save = useSaveDisplayMode();
  const [failed, setFailed] = useState(false);
  return (
    <div className="bg-muted px-4 py-2 text-center text-xs text-muted-foreground">
      {account ? (
        <>
          <span>{t('proNotice', { name: account.name || account.email })}</span>
          <button
            type="button"
            className={action}
            onClick={() => void save('Lite').then((saved) => setFailed(!saved))}
          >
            {t('openLite')}
          </button>
          {failed && <span role="alert"> {experience('failed')}</span>}
        </>
      ) : (
        <>
          <span>{shell('demoNotice')}</span>
          <a className={action} href={'/' + locale + '/auth/sign-in'}>
            {t('signIn')}
          </a>
        </>
      )}
    </div>
  );
}
