import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

const layout =
  'grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-sm py-2.5 text-start hover:text-primary';

export function LiteRow({
  href,
  onSelect,
  title,
  detail,
  amount,
  positive,
  muted,
  badge,
}: {
  title: string;
  detail: string;
  amount: string;
  positive?: boolean;
  muted?: boolean;
  badge?: ReactNode;
} & ({ href: string; onSelect?: undefined } | { href?: undefined; onSelect: () => void })) {
  const content = (
    <>
      <span className="grid min-w-0 gap-0.5">
        <span className="text-sm font-semibold break-words">{title}</span>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </span>
      <span className="grid justify-items-end gap-1">
        <span
          className={cn(
            'text-sm font-semibold tabular-nums',
            positive && 'text-success',
            muted && 'text-muted-foreground line-through',
          )}
        >
          {amount}
        </span>
        {badge}
      </span>
    </>
  );
  return (
    <li>
      {href !== undefined ? (
        <Link href={href} className={layout}>
          {content}
        </Link>
      ) : (
        <button type="button" onClick={onSelect} className={layout}>
          {content}
        </button>
      )}
    </li>
  );
}
