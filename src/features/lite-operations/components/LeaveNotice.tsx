import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';

export function useLeaveGuard() {
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return {
    asking,
    setDirty,
    stay: () => setAsking(false),
    reset() {
      setDirty(false);
      setAsking(false);
    },
    // Returns true when the surface can close without losing input.
    mayClose() {
      if (dirty) setAsking(true);
      return !dirty;
    },
  };
}

export function LeaveNotice({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const t = useTranslations('LiteOperations');
  return (
    <div
      role="alert"
      className="grid gap-3 rounded-lg border border-warning bg-warning-surface p-3 text-sm text-warning"
    >
      <p className="font-semibold">{t('leave.question')}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" autoFocus onClick={onStay}>
          {t('leave.stay')}
        </Button>
        <Button size="sm" variant="outline" className="text-foreground" onClick={onLeave}>
          {t('leave.close')}
        </Button>
      </div>
    </div>
  );
}
