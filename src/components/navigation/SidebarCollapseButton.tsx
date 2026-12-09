'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { IconButton } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Overlays';

export function SidebarCollapseButton({
  compact,
  onToggle,
}: {
  compact: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations('Shell');
  const label = t(compact ? 'expandSidebar' : 'collapseSidebar');
  const Icon = compact ? PanelLeftOpen : PanelLeftClose;
  return (
    <Tooltip label={label}>
      <IconButton
        label={label}
        aria-controls="desktop-navigation"
        aria-expanded={!compact}
        onClick={onToggle}
        className="size-9"
      >
        <Icon aria-hidden="true" />
      </IconButton>
    </Tooltip>
  );
}
