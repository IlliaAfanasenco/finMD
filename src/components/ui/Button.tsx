import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const variants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-semibold transition-colors duration-(--motion-fast) [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground enabled:hover:bg-primary-hover enabled:active:bg-primary-active',
        secondary:
          'bg-secondary text-secondary-foreground enabled:hover:bg-muted enabled:active:bg-border',
        outline: 'border border-input bg-card enabled:hover:bg-muted enabled:active:bg-border',
        ghost: 'enabled:hover:bg-muted enabled:active:bg-border',
        destructive:
          'border border-error bg-error-surface text-error enabled:hover:bg-error enabled:hover:text-card',
      },
      size: {
        sm: 'min-h-10 px-3 text-xs',
        md: 'min-h-11 px-4 text-sm',
        lg: 'min-h-12 px-5 text-base',
        icon: 'size-11',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof variants>;

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(variants({ variant, size }), className)} {...props} />;
}

export function IconButton({
  label,
  variant = 'ghost',
  ...props
}: Omit<ButtonProps, 'size' | 'aria-label'> & { label: string }) {
  return <Button aria-label={label} size="icon" variant={variant} {...props} />;
}
