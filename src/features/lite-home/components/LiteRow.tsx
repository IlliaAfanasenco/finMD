import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

export function LiteRow({
  href,
  title,
  detail,
  amount,
  positive,
  badge,
}: {
  href: string;
  title: string;
  detail: string;
  amount: string;
  positive?: boolean;
  badge?: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-sm py-2.5 hover:text-primary"
      >
        <span className="grid min-w-0 gap-0.5">
          <span className="text-sm font-semibold break-words">{title}</span>
          <span className="text-xs text-muted-foreground">{detail}</span>
        </span>
        <span className="grid justify-items-end gap-1">
          <span className={cn('text-sm font-semibold tabular-nums', positive && 'text-success')}>
            {amount}
          </span>
          {badge}
        </span>
      </Link>
    </li>
  );
}
