import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DesignSystemPage } from '@/features/design-system/DesignSystemPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('DesignSystem');
  return { title: t('title') + ' · Business OS', robots: { index: false, follow: false } };
}

export default function Page() {
  return <DesignSystemPage />;
}
