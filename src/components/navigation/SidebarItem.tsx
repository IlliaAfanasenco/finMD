'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { pathIsActive, type NavigationItem } from '@/config/navigation';
import { Tooltip } from '@/components/ui/Overlays';
import { cn } from '@/lib/utils';

export function SidebarItem({
  item,
  pathname,
  compact,
  note,
  onNavigate,
}: {
  item: NavigationItem;
  pathname: string;
  compact?: boolean;
  // Short text after the label, for example when a section has no data yet.
  note?: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations('Navigation');
  const { key, href, icon: Icon } = item;
  const active = pathIsActive(pathname, href);
  const label = t(key);
  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={compact ? [label, note].filter(Boolean).join(', ') : undefined}
      className={cn(
        'flex min-h-9 items-center gap-2.5 rounded-md px-2.5 py-1 text-sm font-medium transition-colors duration-(--motion-fast) max-lg:min-h-11',
        active
          ? 'bg-secondary font-semibold text-secondary-foreground'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        compact && 'min-h-10 justify-center px-0',
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {!compact && <span className="min-w-0 leading-snug">{label}</span>}
      {!compact && note && <span className="ms-auto text-xs font-normal">{note}</span>}
    </Link>
  );
  return compact ? (
    <Tooltip label={[label, note].filter(Boolean).join(', ')}>{link}</Tooltip>
  ) : (
    link
  );
}
