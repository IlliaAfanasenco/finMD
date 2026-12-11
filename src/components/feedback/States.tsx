import type { ReactNode } from 'react';
import { AlertCircle, Inbox, type LucideIcon } from 'lucide-react';
import { Skeleton, Spinner } from '@/components/ui/Feedback';

type StateProps = {
  title: string;
  titleAs?: 'p' | 'h1';
  description?: string;
  action?: ReactNode;
  icon?: LucideIcon;
};

function State({
  title,
  titleAs: Title = 'p',
  description,
  action,
  icon: Icon = Inbox,
}: StateProps) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-6 text-center">
      <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
      <Title className="font-semibold">{title}</Title>
      {description ? (
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action}
    </div>
  );
}

export function EmptyState(props: StateProps) {
  return <State {...props} />;
}

export function ErrorState(props: StateProps) {
  return (
    <div role="alert">
      <State icon={AlertCircle} {...props} />
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" className="grid gap-3 rounded-lg border border-border p-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        {label}
      </div>
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}
