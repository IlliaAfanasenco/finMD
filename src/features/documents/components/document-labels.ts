import { useTranslations } from 'next-intl';
import { categories, type DocumentStatus } from '../model';
import type { StatusTone } from '@/components/ui/Badge';

export function useDocumentCategoryLabel() {
  const t = useTranslations('Documents.categories');
  return (value: string) => {
    const category = categories.find((item) => item === value);
    return category ? t(category) : value;
  };
}

export const statusTones: Record<DocumentStatus, StatusTone> = {
  new: 'info',
  review: 'warning',
  processed: 'success',
  invalid: 'error',
};
