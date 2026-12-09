import type { ComponentProps } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

const control =
  'min-h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-base text-foreground sm:text-sm placeholder:text-muted-foreground enabled:hover:border-ring aria-invalid:border-error';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(control, 'min-h-24 resize-y py-2.5', className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative block min-w-0">
      <select className={cn(control, 'appearance-none pr-9', className)} {...props}>
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}

export function SearchInput({ className, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
  return (
    <span className="relative block min-w-0">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input {...props} type="search" className={cn('pl-9', className)} />
    </span>
  );
}

export function NumberInput(props: Omit<ComponentProps<typeof Input>, 'type'>) {
  return <Input inputMode="decimal" {...props} type="number" />;
}

export function CurrencyInput({
  currency,
  ...props
}: Omit<ComponentProps<typeof Input>, 'type' | 'inputMode' | 'pattern'> & { currency: string }) {
  return (
    <div className="flex items-center gap-2">
      <Input {...props} type="text" inputMode="decimal" pattern={'[+\\-]?[0-9]+([.,][0-9]+)?'} />
      <span
        aria-hidden="true"
        className="shrink-0 rounded-md bg-muted px-2 py-1 text-xs font-semibold"
      >
        {currency}
      </span>
    </div>
  );
}

export function DatePicker({ className, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
  return <Input {...props} type="date" className={cn('max-w-full', className)} />;
}
