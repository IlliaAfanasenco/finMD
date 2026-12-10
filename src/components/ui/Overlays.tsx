'use client';
import type { ReactElement, ReactNode } from 'react';
import {
  AlertDialog as AlertPrimitive,
  Dialog as DialogPrimitive,
  Popover as PopoverPrimitive,
  Tooltip as TooltipPrimitive,
} from 'radix-ui';
import { X } from 'lucide-react';
import { Button, IconButton } from './Button';
import { cn } from '@/lib/utils';

const backdrop = 'fixed inset-0 z-30 animate-enter bg-overlay';
const panel =
  'fixed z-40 grid max-h-[85dvh] animate-enter content-start gap-4 overflow-y-auto border border-border bg-popover p-5 text-foreground shadow-panel sm:p-6';
const centered =
  'top-1/2 left-1/2 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl';
const positions = {
  center: centered,
  bottom: 'inset-x-0 bottom-0 mx-auto max-w-xl rounded-t-xl',
  responsive:
    'inset-x-0 bottom-[var(--dialog-keyboard-offset,0px)] max-h-[min(92dvh,var(--dialog-visible-height,92dvh))] rounded-t-xl pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:inset-x-auto lg:bottom-auto lg:top-1/2 lg:left-1/2 lg:w-[calc(100%-2rem)] lg:max-w-lg lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-xl',
  end: 'inset-y-0 end-0 h-dvh w-full max-h-dvh max-w-md rounded-s-xl pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]',
};

type DialogProps = {
  trigger?: ReactElement;
  title: string;
  description: string;
  closeLabel: string;
  children?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

function fitVisualViewport(panel: HTMLDivElement | null) {
  const viewport = window.visualViewport;
  if (!panel || !viewport) return;
  function fit() {
    if (!panel || !viewport) return;
    const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    panel.style.setProperty('--dialog-keyboard-offset', `${bottom}px`);
    panel.style.setProperty('--dialog-visible-height', `${viewport.height}px`);
  }
  fit();
  viewport.addEventListener('resize', fit);
  viewport.addEventListener('scroll', fit);
  return () => {
    viewport.removeEventListener('resize', fit);
    viewport.removeEventListener('scroll', fit);
  };
}

function DialogSurface({
  trigger,
  title,
  description,
  closeLabel,
  children,
  position,
  open,
  onOpenChange,
  onOpenAutoFocus,
  onCloseAutoFocus,
}: DialogProps & { position: keyof typeof positions }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={backdrop} />
        <DialogPrimitive.Content
          ref={position === 'responsive' ? fitVisualViewport : undefined}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(panel, positions[position])}
        >
          <header className="grid gap-1 pe-11">
            <DialogPrimitive.Title className="text-section font-semibold">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-sm text-muted-foreground">
              {description}
            </DialogPrimitive.Description>
          </header>
          <DialogPrimitive.Close asChild>
            <IconButton label={closeLabel} className="absolute end-2 top-2">
              <X aria-hidden="true" />
            </IconButton>
          </DialogPrimitive.Close>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function Dialog({ responsive, ...props }: DialogProps & { responsive?: boolean }) {
  return <DialogSurface {...props} position={responsive ? 'responsive' : 'center'} />;
}

export function Drawer(props: DialogProps) {
  return <DialogSurface {...props} position="bottom" />;
}

export function Sheet(props: DialogProps) {
  return <DialogSurface {...props} position="end" />;
}

export function AlertDialog({
  trigger,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onConfirm,
}: {
  trigger: ReactElement;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  return (
    <AlertPrimitive.Root>
      <AlertPrimitive.Trigger asChild>{trigger}</AlertPrimitive.Trigger>
      <AlertPrimitive.Portal>
        <AlertPrimitive.Overlay className={backdrop} />
        <AlertPrimitive.Content className={cn(panel, centered)}>
          <header className="grid gap-1">
            <AlertPrimitive.Title className="text-section font-semibold">
              {title}
            </AlertPrimitive.Title>
            <AlertPrimitive.Description className="text-sm text-muted-foreground">
              {description}
            </AlertPrimitive.Description>
          </header>
          <footer className="flex flex-wrap justify-end gap-2">
            <AlertPrimitive.Cancel asChild>
              <Button variant="outline">{cancelLabel}</Button>
            </AlertPrimitive.Cancel>
            <AlertPrimitive.Action asChild>
              <Button variant="destructive" onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </AlertPrimitive.Action>
          </footer>
        </AlertPrimitive.Content>
      </AlertPrimitive.Portal>
    </AlertPrimitive.Root>
  );
}

export function Popover({
  trigger,
  label,
  children,
  open,
  onOpenChange,
}: {
  trigger: ReactElement;
  label: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          aria-label={label}
          sideOffset={8}
          collisionPadding={12}
          className="z-40 w-72 max-w-[calc(100vw-1.5rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto animate-enter rounded-lg border border-border bg-popover p-4 text-sm shadow-panel"
        >
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

export function Tooltip({ children, label }: { children: ReactElement; label: string }) {
  return (
    <TooltipPrimitive.Provider delayDuration={250}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            sideOffset={7}
            collisionPadding={12}
            className="z-50 max-w-xs animate-enter rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background"
          >
            {label}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
