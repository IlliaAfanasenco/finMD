'use client';
import { Progress as Primitive } from 'radix-ui';

export function Progress({
  value,
  label,
  valueLabel,
}: {
  value: number;
  label: string;
  valueLabel?: string;
}) {
  const percent = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <Primitive.Root
      aria-label={label}
      value={percent}
      getValueLabel={valueLabel ? () => valueLabel : undefined}
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
    >
      <Primitive.Indicator
        className="h-full rounded-full bg-primary transition-[width] duration-(--motion-medium)"
        style={{ width: percent + '%' }}
      />
    </Primitive.Root>
  );
}
