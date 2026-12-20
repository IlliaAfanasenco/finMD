'use client';
import { useCallback, useEffect, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { AccountView } from '@/server/auth/policy';
import { AccountForm, Field, Preference } from './AccountForm';

export function PersonalAccount({
  account,
  sessionsOnly,
}: {
  account: AccountView;
  sessionsOnly: boolean;
}) {
  const locale = useLocale(),
    t = useTranslations('Authentication'),
    app = useTranslations('ServerApp');
  const path = '/' + locale + '/account';
  const signIn = '/' + locale + '/auth/sign-in';
  const currentId = account.sessions.find((s) => s.current)?.id;
  const channelRef = useRef<BroadcastChannel | null>(null);
  const leaving = useRef(false);
  const navigate = useCallback((destination: string) => {
    if (leaving.current) return;
    leaving.current = true;
    window.location.replace(destination);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      if (leaving.current || document.visibilityState === 'hidden') return;
      try {
        const response = await fetch('/api/account/current', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) {
          navigate(response.status === 401 ? signIn : path);
          return;
        }
        const fresh: AccountView = await response.json();
        if (fresh.sessions.find((s) => s.current)?.id !== currentId) navigate(path);
      } catch {
        if (!controller.signal.aborted) navigate(path);
      }
    }
    const channel = new BroadcastChannel('finmd-account');
    channelRef.current = channel;
    channel.onmessage = (event) =>
      navigate(event.data === 'signed-out' ? signIn : location.pathname);
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', restored);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      controller.abort();
      channelRef.current = null;
      channel.close();
      window.removeEventListener('pageshow', restored);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [currentId, path, signIn, navigate]);
  function refresh(destination?: string) {
    channelRef.current?.postMessage(destination === signIn ? 'signed-out' : 'changed');
    navigate(destination ?? location.pathname);
  }
  const section = 'grid gap-4 rounded-xl border border-border bg-card p-5 sm:p-6';
  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t(sessionsOnly ? 'sessions' : 'account')}
      </h1>
      <a
        className="flex min-h-12 items-center justify-center rounded-md bg-primary px-4 font-semibold text-primary-foreground"
        href={'/' + locale + '/dashboard'}
      >
        {app('open')}
      </a>
      <nav className="flex flex-wrap gap-5 text-sm text-primary">
        <a className="underline" aria-current={!sessionsOnly ? 'page' : undefined} href={path}>
          {t('account')}
        </a>
        <a
          className="underline"
          aria-current={sessionsOnly ? 'page' : undefined}
          href={path + '/sessions'}
        >
          {t('sessions')}
        </a>
      </nav>
      {sessionsOnly ? (
        <>
          {account.sessions.map((s) => (
            <section key={s.id} className={section}>
              <h2 className="font-semibold">
                {s.device || t('device')}
                {s.current ? ' · ' + t('current') : ''}
              </h2>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                {(['created', 'active', 'expires'] as const).map((key) => (
                  <div key={key} className="col-span-2 grid grid-cols-2 gap-3">
                    <dt className="text-muted-foreground">{t(key)}</dt>
                    <dd>{s[key]} UTC</dd>
                  </div>
                ))}
              </dl>
              <AccountForm
                secondary
                action="revoke"
                sessionId={s.id}
                onDone={() => refresh(s.current ? signIn : undefined)}
              />
            </section>
          ))}
          <section className={section}>
            <AccountForm secondary action="logout-others" onDone={() => refresh()} />
            <AccountForm secondary action="logout-all" onDone={() => refresh(signIn)} />
          </section>
        </>
      ) : (
        <>
          <section className={section}>
            <div>
              <h2 className="font-semibold">{t('verified')}</h2>
              <p className="break-all text-sm text-muted-foreground">{account.email}</p>
            </div>
            <AccountForm action="settings">
              <Field name="name" autoComplete="name" defaultValue={account.name} />
              <Preference name="language" options={['ru', 'ro', 'en']} value={account.language} />
              <Preference
                name="displayMode"
                options={['Pro', 'Lite']}
                value={account.displayMode}
              />
            </AccountForm>
          </section>
          <section className={section}>
            <h2 className="font-semibold">{t('change-password')}</h2>
            <AccountForm action="change-password" onDone={() => refresh(signIn)}>
              <Field name="currentPassword" type="password" autoComplete="current-password" />
              <Field name="password" type="password" autoComplete="new-password" />
              <Field name="confirmation" type="password" autoComplete="new-password" />
            </AccountForm>
          </section>
        </>
      )}
      <AccountForm secondary action="logout" onDone={() => refresh(signIn)} />
    </div>
  );
}
