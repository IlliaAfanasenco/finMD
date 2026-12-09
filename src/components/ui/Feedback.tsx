import type { ComponentProps } from 'react';
import { AlertCircle, CheckCircle2, Info, LoaderCircle, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

const alerts = {
  info: { style: 'border-info/25 bg-info-surface text-info', Icon: Info },
  success: { style: 'border-success/25 bg-success-surface text-success', Icon: CheckCircle2 },
  warning: { style: 'border-warning/25 bg-warning-surface text-warning', Icon: TriangleAlert },
  error: { style: 'border-error/25 bg-error-surface text-error', Icon: AlertCircle },
};

export function Alert({
  tone = 'info',
  title,
  children,
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'title'> & { tone?: keyof typeof alerts; title?: string }) {
  const { Icon, style } = alerts[tone];
  return (
    <div
      className={cn('flex items-start gap-3 rounded-lg border p-3 text-sm', style, className)}
      {...props}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

export function Spinner({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span className={cn('inline-flex motion-safe:animate-spin', className)} {...props}>
      <LoaderCircle aria-hidden="true" className="size-4" />
    </span>
  );
}

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('rounded-md bg-muted motion-safe:animate-pulse', className)}
      {...props}
      aria-hidden="true"
    />
  );
}
