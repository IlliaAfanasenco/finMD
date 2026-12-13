'use client';
import { useState, useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AccountForm, Field, Preference } from './AccountForm';

export const publicScreens = [
  'sign-in',
  'sign-up',
  'verify-email',
  'forgot-password',
  'reset-password',
] as const;
export type PublicScreen = (typeof publicScreens)[number];

function subscribeFragment(notify: () => void) {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
}

export function AuthScreen({ screen }: { screen: PublicScreen }) {
  const locale = useLocale(),
    t = useTranslations('Authentication');
  const token = useSyncExternalStore(
    subscribeFragment,
    () => location.hash.slice(1),
    () => '',
  );
  const [completed, setCompleted] = useState(false);
  const linkScreen = screen === 'verify-email' || screen === 'reset-password';
  const email = screen === 'sign-up' || screen === 'sign-in' || screen === 'forgot-password';
  return (
    <section className="grid gap-6 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t(screen)}</h1>
      {completed ? (
        <p role="status">{t('success')}</p>
      ) : !linkScreen || token ? (
        <AccountForm
          action={screen}
          token={linkScreen ? token : undefined}
          onDone={
            linkScreen
              ? () => {
                  history.replaceState(null, '', location.pathname);
                  setCompleted(true);
                }
              : undefined
          }
        >
          {screen === 'sign-up' && <Field name="name" autoComplete="name" />}
          {email && <Field name="email" type="email" autoComplete="username" />}
          {(screen === 'sign-in' || screen === 'sign-up' || screen === 'reset-password') && (
            <Field
              name="password"
              type="password"
              autoComplete={screen === 'sign-in' ? 'current-password' : 'new-password'}
            />
          )}
          {(screen === 'sign-up' || screen === 'reset-password') && (
            <Field name="confirmation" type="password" autoComplete="new-password" />
          )}
          {screen === 'sign-up' && (
            <Preference name="language" options={['ru', 'ro', 'en']} value={locale} />
          )}
        </AccountForm>
      ) : screen === 'verify-email' ? (
        <AccountForm action="resend">
          <Field name="email" type="email" autoComplete="email" />
        </AccountForm>
      ) : (
        <p>{t('expired')}</p>
      )}
      <nav className="flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-4 text-sm text-primary">
        {(['sign-in', 'sign-up', 'forgot-password', 'verify-email'] as const)
          .filter((s) => s !== screen)
          .map((s) => (
            <a key={s} className="underline" href={'/' + locale + '/auth/' + s}>
              {t(s === 'verify-email' ? 'resend' : s)}
            </a>
          ))}
      </nav>
    </section>
  );
}
