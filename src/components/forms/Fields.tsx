import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function FormError({ children, ...props }: ComponentProps<'p'>) {
  return (
    <p role="alert" className="text-sm font-medium text-error" {...props}>
      {children}
    </p>
  );
}

export function FormField({
  id,
  label,
  description,
  error,
  disabled,
  children,
}: {
  id: string;
  label: string;
  description?: string;
  error?: string;
  disabled?: boolean;
  children: (props: {
    id: string;
    disabled?: boolean;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
  }) => ReactNode;
}) {
  const describedBy = [description ? id + '-description' : '', error ? id + '-error' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <div
      data-invalid={error ? true : undefined}
      data-disabled={disabled || undefined}
      className="grid min-w-0 gap-1.5"
    >
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({
        id,
        disabled,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy || undefined,
      })}
      {description ? (
        <p id={id + '-description'} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
      {error ? <FormError id={id + '-error'}>{error}</FormError> : null}
    </div>
  );
}

export function FieldGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('grid gap-4', className)} {...props} />;
}

export function Checkbox({
  label,
  hideLabel,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & { label: string; hideLabel?: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input {...props} type="checkbox" className={cn('size-4 accent-primary', className)} />
      <span className={hideLabel ? 'sr-only' : undefined}>{label}</span>
    </label>
  );
}

export function RadioGroup({
  label,
  name,
  options,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  name: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-x-4">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onValueChange(option.value)}
              className="size-4 accent-primary"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Switch({
  label,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'type' | 'role'> & { label: string }) {
  return (
    <label className="relative flex min-h-11 items-center gap-2.5 text-sm">
      <input
        {...props}
        type="checkbox"
        role="switch"
        className={cn('peer absolute inset-0 size-full opacity-0', className)}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none relative h-6 w-11 rounded-full border border-input bg-muted transition-colors duration-(--motion-fast) before:absolute before:left-0.5 before:top-0.5 before:size-4 before:rounded-full before:bg-muted-foreground before:transition-transform before:duration-(--motion-fast) peer-checked:border-primary peer-checked:bg-primary peer-checked:before:translate-x-5 peer-checked:before:bg-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-(--disabled-opacity)"
      />
      {label}
    </label>
  );
}
