import { ArrowRight, CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { Link } from '@/i18n/navigation';
import type { LiteHome } from '../lite-home';

export function LiteTodo({ items }: { items: LiteHome['todo'] }) {
  const t = useTranslations('LiteHome');
  return (
    <Card aria-labelledby="lite-todo" className="grid gap-2">
      <h2 id="lite-todo" className="text-section font-semibold tracking-tight">
        {t('todo.title')}
      </h2>
      {items.length ? (
        <ul className="divide-y divide-border">
          {items.map(({ key, count, href }) => (
            <li key={key}>
              <Link
                href={href}
                className="flex min-h-12 items-center justify-between gap-3 rounded-sm py-2 text-sm font-semibold hover:text-primary"
              >
                {t(`todo.${key}`, { count })}
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
          {t('todo.empty')}
        </p>
      )}
    </Card>
  );
}
