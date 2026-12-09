'use client';
import type { ReactElement } from 'react';
import { DropdownMenu as Primitive } from 'radix-ui';

export function DropdownMenu({
  trigger,
  items,
  heading,
}: {
  trigger: ReactElement;
  heading?: ReactElement;
  items: readonly { id: string; label: string; onSelect: () => void; disabled?: boolean }[];
}) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-40 min-w-44 animate-enter rounded-lg border border-border bg-popover p-1 text-sm shadow-panel"
        >
          {heading && <div className="max-w-60 border-b border-border p-3">{heading}</div>}
          <Primitive.Group>
            {items.map(({ id, label, onSelect, disabled }) => (
              <Primitive.Item
                key={id}
                onSelect={onSelect}
                disabled={disabled}
                className="flex min-h-10 cursor-pointer items-center rounded-md px-3 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-(--disabled-opacity) data-[highlighted]:bg-secondary data-[highlighted]:text-secondary-foreground"
              >
                {label}
              </Primitive.Item>
            ))}
          </Primitive.Group>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
