'use client';
import { Toaster, toast } from 'sonner';

export { toast };

export function Toast({ label, closeLabel }: { label: string; closeLabel: string }) {
  return (
    <Toaster
      containerAriaLabel={label}
      closeButton
      position="bottom-right"
      toastOptions={{
        closeButtonAriaLabel: closeLabel,
        unstyled: true,
        classNames: {
          toast:
            'relative flex w-full items-center gap-3 rounded-lg border border-border bg-popover p-4 pe-10 text-sm text-foreground shadow-panel',
          title: 'font-semibold',
          description: 'text-muted-foreground',
          success: 'border-success/35',
          error: 'border-error/35',
          closeButton:
            'absolute top-0 end-0 grid size-9 place-items-center rounded-md hover:bg-muted',
        },
      }}
    />
  );
}
