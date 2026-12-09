'use client';
import { Avatar as Primitive } from 'radix-ui';

export function Avatar({
  src,
  label,
  initials,
}: {
  src?: string;
  label: string;
  initials: string;
}) {
  return (
    <Primitive.Root
      role="img"
      aria-label={label}
      className="inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
    >
      {src ? <Primitive.Image alt="" src={src} className="size-full object-cover" /> : null}
      <Primitive.Fallback aria-hidden="true">{initials}</Primitive.Fallback>
    </Primitive.Root>
  );
}
