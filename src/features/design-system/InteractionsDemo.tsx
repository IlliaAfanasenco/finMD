'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Toast, toast } from '@/components/feedback/Toast';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { SectionHeader } from '@/components/ui/Headers';
import { AlertDialog, Dialog, Drawer, Popover, Sheet } from '@/components/ui/Overlays';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';

export function InteractionsDemo() {
  const t = useTranslations('DesignSystem');
  const [confirmed, setConfirmed] = useState(false);
  const closeLabel = t('close');
  return (
    <section
      id="interactions"
      aria-labelledby="interactions-title"
      className="grid scroll-mt-24 gap-4"
    >
      <SectionHeader id="interactions-title" title={t('interactions')} />
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Card className="grid content-start gap-4">
          <h3 className="font-semibold">{t('overlays')}</h3>
          <div className="flex flex-wrap gap-2">
            <Dialog
              trigger={<Button variant="outline">{t('dialog')}</Button>}
              title={t('dialog')}
              description={t('dialogDescription')}
              closeLabel={closeLabel}
            />
            <AlertDialog
              trigger={<Button variant="destructive">{t('alertDialog')}</Button>}
              title={t('alertDialog')}
              description={t('confirmDescription')}
              cancelLabel={t('cancel')}
              confirmLabel={t('confirm')}
              onConfirm={() => {
                setConfirmed(true);
                toast.success(t('confirmed'));
              }}
            />
            <Drawer
              trigger={<Button variant="outline">{t('drawer')}</Button>}
              title={t('drawer')}
              description={t('drawerDescription')}
              closeLabel={closeLabel}
            />
            <Sheet
              trigger={<Button variant="outline">{t('sheet')}</Button>}
              title={t('sheet')}
              description={t('sheetDescription')}
              closeLabel={closeLabel}
            />
            <Popover
              trigger={<Button variant="outline">{t('popover')}</Button>}
              label={t('popover')}
            >
              {t('popoverDescription')}
            </Popover>
            <Button
              variant="secondary"
              onClick={() =>
                toast.success(t('toastMessage'), { description: t('toastDescription') })
              }
            >
              {t('toast')}
            </Button>
          </div>
          {confirmed ? (
            <output className="text-sm font-semibold text-success">{t('confirmed')}</output>
          ) : null}
        </Card>
        <Card className="grid content-start gap-3">
          <h3 className="font-semibold">{t('navigation')}</h3>
          <Tabs defaultValue="overview" className="grid gap-3">
            <TabsList aria-label={t('tabs')} className="w-fit">
              <TabsTrigger value="overview">{t('overview')}</TabsTrigger>
              <TabsTrigger value="details">{t('details')}</TabsTrigger>
              <TabsTrigger value="archived" disabled>
                {t('disabled')}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="text-sm text-muted-foreground">
              {t('overviewDescription')}
            </TabsContent>
            <TabsContent value="details" className="text-sm text-muted-foreground">
              {t('detailsDescription')}
            </TabsContent>
          </Tabs>
          <div>
            <DropdownMenu
              trigger={<Button variant="outline">{t('menu')}</Button>}
              items={[
                {
                  id: 'show',
                  label: t('showMessage'),
                  onSelect: () => toast.info(t('toastMessage')),
                },
                {
                  id: 'reset',
                  label: t('resetConfirmation'),
                  onSelect: () => setConfirmed(false),
                  disabled: !confirmed,
                },
              ]}
            />
          </div>
          <Accordion type="single" collapsible>
            <AccordionItem value="keyboard">
              <AccordionTrigger>{t('keyboard')}</AccordionTrigger>
              <AccordionContent>{t('keyboardDescription')}</AccordionContent>
            </AccordionItem>
          </Accordion>
        </Card>
      </div>
      <Toast label={t('notifications')} closeLabel={closeLabel} />
    </section>
  );
}
