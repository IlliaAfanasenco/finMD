import { useTranslations } from 'next-intl';
import { Input, Textarea } from '@/components/forms/Controls';
import type {
  ReportContext,
  ReportField,
  ReportFieldId,
  ReportSnapshot,
  ReportTemplateVersion,
  ReportTraces,
  ReportValues,
  SourceReference,
} from '@/domain/reporting/model';
import { reportFieldIds } from '@/domain/reporting/model';
import type { ValidationIssue } from '@/domain/reporting/validation';
import { accountingHref } from '@/features/accounting/navigation';
import { Link } from '@/i18n/navigation';
import { Field } from './common';

function sourceHref(source: SourceReference, context: ReportContext) {
  const query = { registration: context.registrationId, period: context.periodId };
  switch (source.kind) {
    case 'account':
      return accountingHref('ledger', { ...query, account: source.id });
    case 'entry':
      return accountingHref('journal', { ...query, record: source.id });
    case 'trialBalance':
      return accountingHref('trial-balance', query);
    case 'document':
      return '/documents/' + encodeURIComponent(source.id);
    case 'counterparty':
      return '/counterparties/' + encodeURIComponent(source.id);
    case 'transaction':
      return '/transactions?record=' + encodeURIComponent(source.id);
    case 'invoice':
      return '/invoices?record=' + encodeURIComponent(source.id);
    default:
      return undefined;
  }
}
export function FieldSourceDetails({
  field,
  traces,
  context,
}: {
  field: ReportFieldId;
  traces: ReportTraces;
  context: ReportContext;
}) {
  const t = useTranslations('Reporting');
  const trace = traces[field];
  if (!trace) return <p className="text-xs text-muted-foreground">{t('source.manual')}</p>;
  return (
    <details className="min-w-0 text-sm">
      <summary className="cursor-pointer text-primary">
        {t('fieldSources', { count: trace.sources.length })}
      </summary>
      <p className="mt-2 text-muted-foreground">
        {t(`mapping.${trace.rule}`, { version: trace.version })}
      </p>
      <ul className="mt-2 grid gap-2">
        {trace.sources.map((source) => {
          const href = sourceHref(source, context);
          const label = [
            t(`source.${source.kind}`),
            source.label,
            source.amount && `${source.amount} ${context.currency}`,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <li
              key={`${source.kind}:${source.id}:${source.lineIndex ?? ''}`}
              className="wrap-anywhere"
            >
              {href ? (
                <Link className="text-primary underline" href={href}>
                  {label}
                </Link>
              ) : (
                label
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
export function ReportFieldEditor({
  field,
  value,
  currency,
  onChange,
  issue,
}: {
  field: ReportField;
  value: string;
  currency: string;
  onChange: (value: string) => void;
  issue?: ValidationIssue;
}) {
  const t = useTranslations('Reporting');
  return (
    <Field
      id={`report-field-${field.id}`}
      label={t(`fields.${field.id}`) + (field.type === 'money' ? ` (${currency})` : '')}
      error={issue && t(`issues.${issue.code}`)}
    >
      {(props) =>
        field.type === 'text' ? (
          <Textarea
            {...props}
            maxLength={2000}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <Input
            {...props}
            inputMode="decimal"
            maxLength={40}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        )
      }
    </Field>
  );
}
export function ReportFormRenderer({
  template,
  context,
  values,
  traces,
  issues,
  professional,
  onChange,
}: {
  template: ReportTemplateVersion;
  context: ReportContext;
  values: ReportValues;
  traces: ReportTraces;
  issues: readonly ValidationIssue[];
  professional: boolean;
  onChange: (field: ReportFieldId, value: string) => void;
}) {
  const t = useTranslations('Reporting');
  return template.sections.map((section) => (
    <fieldset key={section.id} className="grid min-w-0 gap-4 sm:grid-cols-3">
      <legend className="mb-3 text-base font-semibold">{t(`formSections.${section.id}`)}</legend>
      {section.fields.map((field) => (
        <div key={field.id} className={field.type === 'text' ? 'min-w-0 sm:col-span-3' : 'min-w-0'}>
          <ReportFieldEditor
            field={field}
            currency={context.currency}
            value={values[field.id]}
            issue={issues.find((issue) => issue.field === field.id)}
            onChange={(value) => onChange(field.id, value)}
          />
          {professional && values[field.id] && (
            <div className="mt-2">
              <FieldSourceDetails field={field.id} traces={traces} context={context} />
            </div>
          )}
        </div>
      ))}
    </fieldset>
  ));
}
export function ReportPreview({
  context,
  snapshot,
}: {
  context: ReportContext;
  snapshot: Pick<ReportSnapshot, 'values' | 'traces'>;
}) {
  const t = useTranslations('Reporting');
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {reportFieldIds.map((field) => (
        <div key={field} className="min-w-0 rounded-md border border-border p-3">
          <dt className="text-sm text-muted-foreground">{t(`fields.${field}`)}</dt>
          <dd className="my-1 whitespace-pre-wrap wrap-anywhere font-semibold">
            {snapshot.values[field]
              ? snapshot.values[field] + (field === 'explanation' ? '' : ` ${context.currency}`)
              : t('unknown')}
          </dd>
          {snapshot.values[field] && (
            <dd>
              <FieldSourceDetails field={field} traces={snapshot.traces} context={context} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
export function ReportValidationPanel({
  issues,
  linkFields = false,
}: {
  issues: readonly ValidationIssue[];
  linkFields?: boolean;
}) {
  const t = useTranslations('Reporting');
  return (
    <ul className="grid gap-2 text-sm" aria-label={t('checks')}>
      {issues.map(({ code, severity, field }) => (
        <li
          key={`${code}-${field ?? ''}`}
          className={severity === 'error' ? 'text-error' : 'text-muted-foreground'}
        >
          <strong>{t(`severity.${severity}`)}</strong>
          {' · '}
          {field &&
            (linkFields ? (
              <a className="underline" href={`#report-field-${field}`}>
                {t(`fields.${field}`)}
              </a>
            ) : (
              t(`fields.${field}`)
            ))}
          {field && ' · '}
          {t(`issues.${code}`)}
        </li>
      ))}
    </ul>
  );
}
