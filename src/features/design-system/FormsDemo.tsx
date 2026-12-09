'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import {
  CurrencyInput,
  DatePicker,
  Input,
  NumberInput,
  Select,
  Textarea,
} from '@/components/forms/Controls';
import { Checkbox, FieldGroup, FormField, RadioGroup, Switch } from '@/components/forms/Fields';
import { DateRangePicker, type DateRange } from '@/components/forms/DateRangePicker';
import { FileUpload } from '@/components/forms/FileUpload';
import { Alert } from '@/components/ui/Feedback';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { isDecimalAmount } from '@/lib/financial-format';
import { SectionHeader } from '@/components/ui/Headers';

const emptyRange = { start: '', end: '' };
type FieldError = 'referenceRequired' | 'amountInvalid' | 'rangeInvalid' | 'fileInvalid';

export function FormsDemo() {
  const t = useTranslations('DesignSystem');
  const [range, setRange] = useState<DateRange>(emptyRange);
  const [files, setFiles] = useState<File[]>([]);
  const [currency, setCurrency] = useState('EUR');
  const [direction, setDirection] = useState('incoming');
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const next: FieldError[] = [];
    if (!String(data.get('reference') ?? '').trim()) next.push('referenceRequired');
    if (
      !isDecimalAmount(
        String(data.get('amount') ?? '')
          .trim()
          .replace(',', '.'),
      )
    )
      next.push('amountInvalid');
    if ((range.start || range.end) && (!range.start || !range.end || range.start > range.end))
      next.push('rangeInvalid');
    if (files.some((file) => !/\.(pdf|csv)$/i.test(file.name))) next.push('fileInvalid');
    setErrors(next);
    setSaved(!next.length);
    if (next.includes('referenceRequired'))
      form.querySelector<HTMLInputElement>('#demo-reference')?.focus();
    else if (next.includes('amountInvalid'))
      form.querySelector<HTMLInputElement>('#demo-amount')?.focus();
  }

  return (
    <section id="forms" aria-labelledby="forms-title" className="grid scroll-mt-24 gap-4">
      <SectionHeader id="forms-title" title={t('forms')} description={t('formDescription')} />
      <Card>
        <form
          onSubmit={submit}
          onChange={() => setSaved(false)}
          onReset={() => {
            setCurrency('EUR');
            setRange(emptyRange);
            setFiles([]);
            setDirection('incoming');
            setErrors([]);
            setSaved(false);
          }}
        >
          <FieldGroup className="sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              id="demo-reference"
              label={t('reference')}
              error={errors.includes('referenceRequired') ? t('referenceRequired') : undefined}
            >
              {(field) => (
                <Input
                  {...field}
                  name="reference"
                  aria-required="true"
                  placeholder={t('referencePlaceholder')}
                />
              )}
            </FormField>
            <FormField
              id="demo-amount"
              label={t('amount')}
              error={errors.includes('amountInvalid') ? t('amountInvalid') : undefined}
            >
              {(field) => (
                <CurrencyInput
                  {...field}
                  name="amount"
                  currency={currency}
                  aria-required="true"
                  placeholder="1250.00"
                />
              )}
            </FormField>
            <FormField id="demo-currency" label={t('currency')}>
              {(field) => (
                <Select
                  {...field}
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                >
                  {['EUR', 'MDL', 'USD', 'RON'].map((code) => (
                    <option key={code}>{code}</option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField id="demo-quantity" label={t('quantity')}>
              {(field) => <NumberInput {...field} min={1} step={1} defaultValue={1} />}
            </FormField>
            <FormField id="demo-date" label={t('date')}>
              {(field) => <DatePicker {...field} />}
            </FormField>
            <FormField id="demo-locked" label={t('locked')} disabled>
              {(field) => <Input {...field} defaultValue="BUS-002" />}
            </FormField>
            <div className="grid min-w-0 gap-2 sm:col-span-2">
              <DateRangePicker
                label={t('dateRange')}
                startLabel={t('startDate')}
                endLabel={t('endDate')}
                value={range}
                onValueChange={setRange}
              />
              {errors.includes('rangeInvalid') ? (
                <Alert tone="error" role="alert">
                  {t('rangeInvalid')}
                </Alert>
              ) : null}
            </div>
            <RadioGroup
              label={t('direction')}
              name="demo-direction"
              value={direction}
              onValueChange={setDirection}
              options={[
                { value: 'incoming', label: t('incoming') },
                { value: 'outgoing', label: t('outgoing') },
              ]}
            />
            <div className="min-w-0 sm:col-span-2">
              <FormField id="demo-note" label={t('note')}>
                {(field) => <Textarea {...field} />}
              </FormField>
            </div>
            <div>
              <Checkbox label={t('receipt')} defaultChecked />
              <Switch label={t('notify')} />
            </div>
            <div className="min-w-0 sm:col-span-2">
              <FileUpload
                label={t('upload')}
                description={t('uploadHint')}
                clearLabel={t('clearFiles')}
                accept=".pdf,.csv"
                multiple
                files={files}
                onFilesChange={setFiles}
                error={errors.includes('fileInvalid') ? t('fileInvalid') : undefined}
              />
            </div>
          </FieldGroup>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit">{t('validate')}</Button>
            <Button type="reset" variant="outline">
              {t('reset')}
            </Button>
          </div>
          {saved ? (
            <Alert tone="success" role="status" className="mt-4">
              {t('formValid')}
            </Alert>
          ) : null}
        </form>
      </Card>
    </section>
  );
}
