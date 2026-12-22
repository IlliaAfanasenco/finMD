import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export default async function NotFound() {
  const t = await getTranslations('Errors');
  return (
    <main className="mx-auto grid max-w-lg gap-3 p-8 text-center">
      <h1 className="text-2xl font-semibold">{t('notFoundTitle')}</h1>
      <p className="text-muted-foreground">{t('notFoundHint')}</p>
      <Link className="text-primary underline" href="/dashboard">
        {t('home')}
      </Link>
    </main>
  );
}
