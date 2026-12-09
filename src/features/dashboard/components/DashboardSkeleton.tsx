import { useTranslations } from 'next-intl';
import { Skeleton } from '@/components/ui/Feedback';

export function DashboardSkeleton() {
  const t = useTranslations('Dashboard');
  return (
    <div role="status" aria-busy="true" className="grid gap-4">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton className="h-10 w-2/3 max-w-100" />
      <Skeleton className="h-17 w-full" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-26" />
        ))}
      </div>
      <Skeleton className="h-65 w-full" />
    </div>
  );
}
