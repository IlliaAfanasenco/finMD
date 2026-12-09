import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, type StatusTone } from '@/components/ui/Badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Feedback';
import { SectionHeader } from '@/components/ui/Headers';
import { Progress } from '@/components/ui/Progress';
import { Separator } from '@/components/ui/Separator';
import { ErrorState, EmptyState, LoadingState } from '@/components/feedback/States';

import { ButtonsDemo } from './ButtonsDemo';

const swatches = [
  { key: 'background', style: 'bg-background' },
  { key: 'card', style: 'bg-card' },
  { key: 'foreground', style: 'bg-foreground' },
  { key: 'muted', style: 'bg-muted' },
  { key: 'border', style: 'bg-border' },
  { key: 'primary', style: 'bg-primary' },
  { key: 'secondary', style: 'bg-secondary' },
  { key: 'ring', style: 'bg-ring' },
  { key: 'success', style: 'bg-success' },
  { key: 'warning', style: 'bg-warning' },
  { key: 'error', style: 'bg-error' },
  { key: 'info', style: 'bg-info' },
] as const;
const tones: StatusTone[] = ['neutral', 'primary', 'success', 'warning', 'error', 'info'];

export async function FoundationsDemo() {
  const t = await getTranslations('DesignSystem');
  return (
    <section
      id="foundations"
      aria-labelledby="foundations-title"
      className="grid scroll-mt-24 gap-4"
    >
      <SectionHeader id="foundations-title" title={t('foundations')} />
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Card className="grid content-start gap-4">
          <CardTitle>{t('palette')}</CardTitle>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {swatches.map(({ key, style }) => (
              <div key={key} className="flex min-w-0 items-center gap-2">
                <dt className="order-2 break-words text-xs font-medium">{t(`colors.${key}`)}</dt>
                <dd
                  aria-hidden="true"
                  className={'size-7 shrink-0 rounded-md border border-input ' + style}
                />
              </div>
            ))}
          </dl>
          <Separator />
          <h3 className="font-semibold">{t('typography')}</h3>
          <div className="grid gap-1">
            <p className="text-heading font-bold tracking-tight">{t('typeHeading')}</p>
            <p className="text-section font-semibold">{t('typeSection')}</p>
            <p className="text-sm">{t('typeBody')}</p>
            <CardDescription className="text-xs">{t('typeCaption')}</CardDescription>
          </div>
        </Card>
        <Card className="grid content-start gap-4">
          <h3 className="font-semibold">{t('buttons')}</h3>
          <ButtonsDemo />
          <Separator />
          <div className="flex flex-wrap items-center gap-2">
            <Avatar label={t('avatar')} initials="BO" />
            {tones.map((tone) => (
              <Badge key={tone} tone={tone}>
                {t(`colors.${tone}`)}
              </Badge>
            ))}
          </div>
          <div className="grid gap-2">
            <p className="text-sm text-muted-foreground">{t('progress', { percent: 64 })}</p>
            <Progress label={t('progress', { percent: 64 })} value={64} />
          </div>
        </Card>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {(['info', 'success', 'warning', 'error'] as const).map((tone) => (
          <Alert key={tone} tone={tone} title={t(`colors.${tone}`)}>
            {t(`alerts.${tone}`)}
          </Alert>
        ))}
      </div>
      <div className="grid min-w-0 gap-3 lg:grid-cols-3">
        <EmptyState title={t('empty')} description={t('emptyDescription')} />
        <ErrorState title={t('error')} description={t('errorDescription')} />
        <LoadingState label={t('loading')} />
      </div>
    </section>
  );
}
