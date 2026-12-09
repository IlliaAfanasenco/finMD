'use client';

import { useState, type ReactElement } from 'react';
import { useTranslations } from 'next-intl';
import { Sheet } from '@/components/ui/Overlays';
import { Sidebar } from './Sidebar';
import { LocaleSwitcher } from './LocaleSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';

export function MobileMenu({ trigger }: { trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  const t = useTranslations('Shell');
  return (
    <Sheet
      title={t('menu')}
      description={t('menuDescription')}
      trigger={trigger}
      closeLabel={t('close')}
      open={open}
      onOpenChange={setOpen}
    >
      <div className="flex items-center gap-1 border-b border-border pb-2">
        <LocaleSwitcher />
        <ThemeSwitcher />
      </div>
      <Sidebar mobile onNavigate={() => setOpen(false)} />
    </Sheet>
  );
}
