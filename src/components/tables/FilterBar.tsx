import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function FilterBar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      role="group"
      className={cn('flex flex-wrap items-end gap-3 [&>*]:min-w-0', className)}
      {...props}
    />
  );
}
