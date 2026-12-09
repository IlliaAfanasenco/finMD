import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

export function Breadcrumbs({
  label,
  links,
  current,
}: {
  label: string;
  links: readonly { id: string; content: ReactNode }[];
  current: string;
}) {
  return (
    <nav aria-label={label}>
      <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground [&_a:hover]:text-primary [&_a]:rounded-sm [&_a]:underline [&_a]:underline-offset-4">
        {links.map(({ id, content }) => (
          <li key={id} className="flex items-center gap-2">
            {content}
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </li>
        ))}
        <li aria-current="page" className="font-semibold text-foreground">
          {current}
        </li>
      </ol>
    </nav>
  );
}
