import { cn } from '@/lib/utils';

export function Separator({
  vertical = false,
  decorative = false,
}: {
  vertical?: boolean;
  decorative?: boolean;
}) {
  return (
    <div
      role={decorative ? 'presentation' : 'separator'}
      aria-orientation={decorative ? undefined : vertical ? 'vertical' : 'horizontal'}
      className={cn('shrink-0 bg-border', vertical ? 'w-px self-stretch' : 'h-px w-full')}
    />
  );
}
