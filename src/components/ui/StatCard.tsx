import type { ReactNode } from 'react';
import { Card, CardContent, CardFooter, CardHeader } from './Card';

export function StatCard({
  label,
  value,
  icon,
  detail,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-muted-foreground">{label}</h3>
        {icon ? (
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-secondary-foreground [&_svg]:size-4"
          >
            {icon}
          </span>
        ) : null}
      </CardHeader>
      <CardContent className="mt-2">
        <p className="break-words text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      </CardContent>
      {detail ? (
        <CardFooter className="mt-2 text-xs text-muted-foreground">{detail}</CardFooter>
      ) : null}
    </Card>
  );
}
