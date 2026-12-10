'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown } from 'lucide-react';
import type { NavigationGroup, NavigationItem } from '@/config/navigation';
import { cn } from '@/lib/utils';
import { SidebarItem } from './SidebarItem';

export function SidebarGroup({
  group,
  compact,
  pathname,
  expanded,
  onToggle,
  onNavigate,
}: {
  group: { key: NavigationGroup['key']; items: readonly NavigationItem[] };
  compact: boolean;
  pathname: string;
  expanded: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
}) {
  const t = useTranslations('NavigationGroups');
  const id = useId();
  const open = expanded || compact;
  const label = t(group.key);
  return (
    <div
      role="group"
      aria-label={label}
      className={compact ? 'border-b border-border pb-1.5 last:border-0' : undefined}
    >
      {!compact && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={onToggle}
          className="flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 text-left text-xs font-semibold text-muted-foreground hover:bg-muted max-lg:min-h-11"
        >
          {label}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'size-3.5 shrink-0 transition-transform duration-(--motion-medium)',
              !expanded && '-rotate-90',
            )}
          />
        </button>
      )}
      <div
        id={id}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-(--motion-medium)',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className={cn('flex min-h-0 flex-col gap-0.5 overflow-hidden', open && 'p-0.5')}>
          {group.items.map((item) => (
            <SidebarItem
              key={item.key}
              item={item}
              pathname={pathname}
              compact={compact}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
