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
import { FileUpload } from '@/components/forms/FileUpload';
import { FormField } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Overlays';
import { Link } from '@/i18n/navigation';
import { documentTypes } from '@/domain/finance/model';
import { ChoiceField, choices } from '@/features/finance/components/FinanceFields';
import { validateQuickAction } from '../quick-action.service';

type Validation = ReturnType<typeof validateQuickAction>;

export function QuickActions({
  trigger,
  initialKind,
  includeReport = false,
}: {
  trigger: ReactElement;
  initialKind?: RecordKind;
  includeReport?: boolean;
}) {
  const t = useTranslations('QuickActions');
  const shell = useTranslations('Shell');
  const financeText = useTranslations('Finance');
  const documentLabels = useTranslations('Dashboard.documentTypes');
  const finance = useFinance();
  const { company } = finance;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [financialRecord, setFinancialRecord] = useState<{ id: string; href: string }>();
  const [kind, setKind] = useState<RecordKind>();
  const [files, setFiles] = useState<File[]>([]);
  const [result, setResult] = useState<Validation>();
  const errorFor = (field: Validation['field']) =>
    result?.error && result.field === field ? t(result.error) : undefined;

  function reset() {
    setKind(undefined);
    setFinancialRecord(undefined);
    setResult(undefined);
    setFiles([]);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind !== 'document' && kind !== 'task') return;
    const next = validateQuickAction(
      kind,
      new FormData(event.currentTarget),
      files[0],
      company,
      crypto.randomUUID(),
      localDate(new Date()),
    );
    if (next.record) {
      saveRecord(next.record);
      setFiles([]);
    }
    setResult(next);
  }

  return (
    <Dialog
      responsive
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) setKind(initialKind);
        else reset();
      }}
      trigger={trigger}
      title={kind ? t(kind) : t('title')}
      description={t('context', { name: company.name })}
      closeLabel={shell('close')}
    >
      {financialRecord || result?.record ? (
        <div className="grid gap-3">
          <p role="status">{t(result?.record?.kind === 'document' ? 'documentSaved' : 'saved')}</p>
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
      ) : kind === 'income' || kind === 'expense' ? (
        <TransactionForm
          key={company.id + kind}
          session={finance}
          intent={kind}
          fixedType
          onBack={reset}
          onSaved={(id) => setFinancialRecord({ id, href: recordRoutes[kind] })}
        />
      ) : kind === 'invoice' ? (
        <InvoiceForm
          key={company.id}
          session={finance}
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
      ) : kind ? (
        <form className="grid gap-4" onSubmit={submit} noValidate>
          {kind === 'document' ? (
            <>
              <ChoiceField
                name="documentType"
                label={financeText('type')}
                options={choices(documentTypes, documentLabels)}
                defaultValue="file"
              />
              <FileUpload
                label={t('file')}
                description={t('fileHint')}
                clearLabel={t('clearFile')}
                files={files}
                onFilesChange={setFiles}
                accept=".pdf,.png,.jpg,.jpeg"
                error={errorFor('file')}
              />
            </>
          ) : (
            <FormField id={id + '-title'} label={t('recordTitle')} error={errorFor('title')}>
              {(field) => <Input {...field} name="title" required maxLength={200} />}
            </FormField>
          )}
          <div className="flex flex-wrap justify-between gap-2">
            <Button variant="ghost" onClick={reset}>
              <ArrowLeft aria-hidden="true" />
              {t('back')}
            </Button>
            <Button type="submit">{t(kind === 'document' ? 'saveMetadata' : 'save')}</Button>
          </div>
        </form>
      ) : (
        <ul className="grid gap-1">
          {recordKinds.map((item) => (
            <li key={item}>
              <Button
                variant="ghost"
                className="w-full justify-between px-2 text-left"
                onClick={() => setKind(item)}
              >
                {t(item)}
                <ArrowRight aria-hidden="true" />
              </Button>
            </li>
          ))}
          {includeReport && (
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
