'use client';

import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { ArrowLeft, ArrowRight, Link2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { localDate } from '@/domain/finance/calendar';
import { useFinance } from '@/features/finance/use-finance';
import { TransactionForm } from '@/features/transactions/components/TransactionForm';
import { InvoiceForm } from '@/features/invoices/components/InvoiceForm';
import {
  recordKinds,
  recordRoutes,
  type RecordKind,
} from '@/features/workspace-records/record.service';
import { saveRecord } from '@/features/workspace-records/use-workspace-records';
import { Input } from '@/components/forms/Controls';
import { DocumentUploader } from '@/features/documents/components/DocumentUploadDialog';
import { FormField } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Overlays';
import { Link } from '@/i18n/navigation';
import { LiteReceiptEntry } from '@/features/lite-documents/components/LiteReceiptEntry';
import { LiteInvoiceForm } from '@/features/lite-invoices/components/LiteInvoiceForm';
import { clearDraft } from '@/features/lite-operations/draft';
import { useDisplayMode } from '@/features/experience/display-mode';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import { LiteOperationEntry } from '@/features/lite-operations/components/LiteOperationEntry';
import { validateQuickAction } from '../quick-action.service';

type Validation = ReturnType<typeof validateQuickAction>;

export function QuickActions({
  trigger,
  initialKind,
  includeReport = false,
  registrationId,
}: {
  trigger: ReactElement;
  initialKind?: RecordKind;
  includeReport?: boolean;
  registrationId?: string;
}) {
  const t = useTranslations('QuickActions');
  const shell = useTranslations('Shell');
  const finance = useFinance();
  const lite = useDisplayMode() === 'Lite';
  const guard = useLeaveGuard();
  // Lite says “issue an invoice”: the word for a bill is also the word for a bank account.
  const liteHome = useTranslations('LiteHome');
  const kindLabel = (value: RecordKind) =>
    lite && value === 'invoice' ? liteHome('invoice') : t(value);
  const { company } = finance;
  const allowedKinds = recordKinds.filter((kind) =>
    finance.canInCompany(
      kind === 'document'
        ? 'documents.upload'
        : kind === 'task'
          ? 'tasks.create'
          : 'finance.create',
    ),
  );
  const report = includeReport && finance.canInCompany('reporting.create');
  const id = useId();
  const [open, setOpen] = useState(false);
  const [financialRecord, setFinancialRecord] = useState<{ id: string; href: string }>();
  const [kind, setKind] = useState<RecordKind>();
  const [result, setResult] = useState<Validation>();
  const errorFor = (field: Validation['field']) =>
    result?.error && result.field === field ? t(result.error) : undefined;

  function close() {
    setOpen(false);
    reset();
  }
  function reset() {
    guard.reset();
    setKind(undefined);
    setFinancialRecord(undefined);
    setResult(undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind !== 'task') return;
    const next = validateQuickAction(
      kind,
      new FormData(event.currentTarget),
      undefined,
      company,
      crypto.randomUUID(),
      localDate(new Date()),
    );
    if (next.record) {
      if (
        !saveRecord(
          next.record,
          finance.directory,
          finance.access.userId,
          finance.workspace.primaryId,
        )
      )
        return;
    }
    setResult(next);
  }

  if (initialKind ? !allowedKinds.includes(initialKind) : !allowedKinds.length && !report)
    return null;
  return (
    <Dialog
      responsive
      open={open}
      onOpenChange={(value) => {
        if (value) {
          setOpen(true);
          setKind(initialKind);
        } else if (guard.mayClose()) close();
      }}
      trigger={trigger}
      title={kind ? kindLabel(kind) : t('title')}
      description={t('context', { name: company.name })}
      closeLabel={shell('close')}
    >
      {guard.asking && (
        <LeaveNotice
          onStay={guard.stay}
          onLeave={() => {
            if (kind === 'income' || kind === 'expense')
              clearDraft({ userId: finance.access.userId, companyId: company.id, kind });
            close();
          }}
        />
      )}
      {financialRecord || result?.record ? (
        <div className="grid gap-3">
          <p role="status">{t('saved')}</p>
          <Link
            className="flex min-h-11 items-center gap-2 font-semibold text-primary"
            href={
              financialRecord
                ? financialRecord.href + '?record=' + encodeURIComponent(financialRecord.id)
                : result?.record
                  ? recordRoutes[result.record.kind] + '#record-' + result.record.id
                  : '/dashboard'
            }
            onClick={() => {
              setOpen(false);
              reset();
            }}
          >
            <Link2 aria-hidden="true" className="size-4" />
            {t('viewRecord')}
          </Link>
          <Button variant="outline" onClick={reset}>
            {t('another')}
          </Button>
        </div>
      ) : lite && (kind === 'income' || kind === 'expense') ? (
        <LiteOperationEntry
          key={company.id + kind}
          session={finance}
          kind={kind}
          registrationId={registrationId}
          onDirty={guard.setDirty}
          onBack={initialKind ? undefined : reset}
          onDone={close}
        />
      ) : kind === 'income' || kind === 'expense' ? (
        <TransactionForm
          key={company.id + kind}
          session={finance}
          intent={kind}
          fixedType
          defaultRegistrationId={registrationId}
          onBack={reset}
          onSaved={(id) => setFinancialRecord({ id, href: recordRoutes[kind] })}
        />
      ) : lite && kind === 'invoice' ? (
        <LiteInvoiceForm
          key={company.id}
          session={finance}
          registrationId={registrationId}
          onDirty={guard.setDirty}
          onBack={initialKind ? undefined : reset}
          onSaved={(invoice) => {
            guard.reset();
            setFinancialRecord({ id: invoice.id, href: '/invoices' });
          }}
        />
      ) : lite && kind === 'document' ? (
        <LiteReceiptEntry
          key={company.id}
          session={finance}
          registrationId={registrationId}
          onDirty={guard.setDirty}
          onDone={close}
        />
      ) : kind === 'invoice' ? (
        <InvoiceForm
          key={company.id}
          session={finance}
          defaultRegistrationId={registrationId}
          onBack={reset}
          onSaved={(id) => setFinancialRecord({ id, href: '/invoices' })}
        />
      ) : kind === 'counterparty' ? (
        <Link
          className="font-medium text-primary"
          href="/counterparties?create=1"
          onClick={() => {
            setOpen(false);
            reset();
          }}
        >
          {t('counterparty')}
        </Link>
      ) : kind === 'document' ? (
        <div className="grid gap-3">
          <DocumentUploader key={company.id} session={finance} />
          {!initialKind && (
            <Button variant="ghost" onClick={reset}>
              {t('back')}
            </Button>
          )}
        </div>
      ) : kind ? (
        <form className="grid gap-4" onSubmit={submit} noValidate>
          <FormField id={id + '-title'} label={t('recordTitle')} error={errorFor('title')}>
            {(field) => <Input {...field} name="title" required maxLength={200} />}
          </FormField>
          <div className="flex flex-wrap justify-between gap-2">
            <Button variant="ghost" onClick={reset}>
              <ArrowLeft aria-hidden="true" />
              {t('back')}
            </Button>
            <Button type="submit">{t('save')}</Button>
          </div>
        </form>
      ) : (
        <ul className="grid gap-1">
          {allowedKinds.map((item) => (
            <li key={item}>
              <Button
                variant="ghost"
                className="w-full justify-between px-2 text-left"
                onClick={() => setKind(item)}
              >
                {kindLabel(item)}
                <ArrowRight aria-hidden="true" />
              </Button>
            </li>
          ))}
          {report && (
            <li>
              <Link
                href="/reports"
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center justify-between gap-2 rounded-md px-2 text-sm font-medium hover:bg-muted"
              >
                {t('prepareReport')}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <p className="px-2 text-xs text-muted-foreground">{t('reportUnavailable')}</p>
            </li>
          )}
        </ul>
      )}
    </Dialog>
  );
}
