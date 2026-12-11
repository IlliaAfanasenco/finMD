import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Input, Select } from '@/components/forms/Controls';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { latestEvent, latestSnapshot } from '@/domain/reporting/service';
import { demoTemplates, emptyValues, mapTrialBalance } from '@/domain/reporting/demo-template';
import { demoWatermark, officialExportAvailability } from '@/domain/reporting/export';
import { officialReadiness, validateReport } from '@/domain/reporting/validation';
import { regulatoryJurisdiction } from '@/domain/reporting/obligations';
import type {
  ReportContext,
  ReportDraft,
  ReportFieldId,
  ReportTraces,
} from '@/domain/reporting/model';
import type { AccountingPeriod } from '@/domain/accounting/model';
import type { ReportingTemplate } from '@/features/reporting-templates/catalog';
import { DetailList } from '@/features/finance/components/FinanceFields';
import { TemplateDetails } from '@/features/reporting-templates/TemplateDetails';
import { refreshDocuments } from '@/features/documents/document-store';
import { accountingHref } from '@/features/accounting/navigation';
import { Link } from '@/i18n/navigation';
import { useReportingActions, type ReportingSession } from '../use-reporting';
import { ActionFeedback, Field, StatusBadge } from './common';
import { ReportFormRenderer, ReportPreview, ReportValidationPanel } from './ReportForm';
import { ReportVersionHistory } from './ReportVersionHistory';

export function ReportBuilderPage({
  session,
  items,
  professional,
  report,
}: {
  session: ReportingSession;
  items: ReportingTemplate[];
  professional: boolean;
  report?: ReportDraft;
}) {
  const t = useTranslations('Reporting');
  const [selected, setSelected] = useState('demo');
  const [revision, setRevision] = useState('');
  const { scope, period } = session;
  if (!scope) return null;
  const template = demoTemplates[scope.jurisdiction];
  const official = items.filter(
    (row) => row.jurisdiction === regulatoryJurisdiction[scope.jurisdiction],
  );
  const versions = official.filter((row) => row.documentId === selected);
  const current = versions.find((row) => row.id === revision) ?? versions[0];

  return (
    <div className="grid min-w-0 gap-4">
      <Card className="grid min-w-0 gap-3 sm:grid-cols-2">
        {report ? (
          <div>
            <h2 className="font-semibold">{t('demoTitle')}</h2>
            <p className="text-sm text-muted-foreground">
              {t('versionNumber', { number: latestSnapshot(report).version })}
            </p>
          </div>
        ) : (
          <Field label={t('form')}>
            {(props) => (
              <Select
                {...props}
                value={selected}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setRevision('');
                }}
              >
                <option value="demo">{t('demoTitle')}</option>
                {[...new Map(official.map((row) => [row.documentId, row])).values()].map((row) => (
                  <option value={row.documentId} key={row.documentId}>
                    {[row.officialCode, row.officialTitle].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label={t('revision')}>
          {(props) => (
            <Select
              {...props}
              value={current?.id ?? template.version}
              disabled={!!report || !current}
              onChange={(e) => setRevision(e.target.value)}
            >
              {current ? (
                versions.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.revision ?? t('unknown')}
                  </option>
                ))
              ) : (
                <option value={template.version}>{t('versionNumber', { number: 1 })}</option>
              )}
            </Select>
          )}
        </Field>
      </Card>
      {current ? (
        <Card className="grid min-w-0 gap-4">
          <TemplateDetails row={current} />
          <ReportValidationPanel issues={officialReadiness} />
          <DetailList
            rows={[
              [t('revisionApplicability'), period ? t('unverified') : t('periodRequired')],
              [t('fieldMapping'), t('mappingUnavailable')],
              [t('formStructure'), t('structureUnavailable')],
            ]}
          />
          <Button className="w-fit" disabled={!officialExportAvailability().allowed}>
            {t('officialExport')}
          </Button>
        </Card>
      ) : period ? (
        <ReportEditor
          key={report ? `${report.id}:${latestSnapshot(report).version}` : period.id}
          session={session}
          period={period}
          report={report}
          professional={professional}
        />
      ) : (
        <Card className="grid gap-2">
          <p>{t('periodRequired')}</p>
          <Link
            className="text-primary underline"
            href={accountingHref('periods', { registration: scope.registrationId })}
          >
            {t('openPeriods')}
          </Link>
          {report && <ReportVersionHistory report={report} />}
        </Card>
      )}
    </div>
  );
}

function ReportEditor({
  session,
  period,
  report,
  professional,
}: {
  session: ReportingSession;
  period: AccountingPeriod;
  report?: ReportDraft;
  professional: boolean;
}) {
  const t = useTranslations('Reporting');
  const actions = useReportingActions(session);
  const saved = report && latestSnapshot(report);
  const event = report && latestEvent(report);
  const [values, setValues] = useState(saved?.values ?? emptyValues);
  const [mapping, setMapping] = useState<{ traces: ReportTraces; available: boolean }>();
  const [reason, setReason] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [manualFields, setManualFields] = useState<ReportFieldId[]>([]);
  const template = demoTemplates[period.jurisdiction];
  const context: ReportContext = report?.context ?? {
    companyId: period.companyId,
    registrationId: period.registrationId,
    jurisdiction: period.jurisdiction,
    currency: period.currency,
    chartVersion: period.chartVersion,
    periodId: period.id,
    start: period.start,
    end: period.end,
    templateId: template.template.id,
    templateVersion: template.version,
  };
  const traces: ReportTraces = {};
  const reference = mapping?.traces ?? saved?.traces;
  for (const [field, trace] of Object.entries(reference ?? {})) {
    const key = template.sections
      .flatMap((section) => section.fields)
      .find((item) => item.id === field)?.id;
    if (key && trace && trace.value === values[key] && !manualFields.includes(key))
      traces[key] = trace;
  }
  const dirty =
    !saved ||
    JSON.stringify(values) !== JSON.stringify(saved.values) ||
    loaded ||
    manualFields.length > 0;
  const issues = saved && !dirty ? validateReport(context, saved, period) : [];
  const target = report && event ? { id: report.id, expected: event.id } : undefined;
  const status = event?.status ?? 'notStarted';
  const scope = session.finance.target(period.registrationId, report?.id, undefined, period.id);
  const allow = (
    permission: 'reporting.create' | 'reporting.review' | 'reporting.approve' | 'reporting.export',
  ) => session.finance.access.can(permission, scope);

  function autofill() {
    const result = mapTrialBalance(session.accountingState, period, session.sources);
    setLoaded(true);
    setManualFields([]);
    if (result.available) setMapping({ traces: result.traces, available: true });
    else setMapping(undefined);
    if (result.available) setValues({ ...result.values, explanation: values.explanation });
  }

  if (report && status === 'archived') {
    return (
      <div className="grid min-w-0 gap-4">
        <Card className="flex flex-wrap justify-between gap-2">
          <Badge>{demoWatermark}</Badge>
          <StatusBadge status={status} />
        </Card>
        <ActionFeedback feedback={actions.feedback} />
        <ReportVersionHistory report={report} />
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      <Card className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge>{demoWatermark}</Badge>
          <StatusBadge status={status} />
        </div>
        <p className="text-sm text-muted-foreground">{t('demoExplanation')}</p>
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void actions.run({
              type: 'save',
              report: target,
              values,
              reason: saved ? reason : reason || t('initialVersion'),
              refreshSources: mapping?.available,
              manualFields,
            });
          }}
        >
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={autofill}
              disabled={actions.busy || session.finance.documentStatus !== 'ready'}
            >
              {t('autofill')}
            </Button>
            <Button
              variant="outline"
              aria-expanded={showPreview}
              onClick={() => setShowPreview(!showPreview)}
            >
              {showPreview ? t('hidePreview') : t('preview')}
            </Button>
          </div>
          {session.finance.documentStatus === 'error' && (
            <p role="alert" className="text-sm text-error">
              {t('documentUnavailable')}{' '}
              <Button variant="outline" onClick={() => void refreshDocuments()}>
                {t('retry')}
              </Button>
            </p>
          )}
          {loaded && (
            <p role="status" className="text-sm">
              {t(mapping?.available ? 'mapped' : 'noRegisters')}
            </p>
          )}
          <ReportFormRenderer
            template={template}
            context={context}
            values={values}
            traces={traces}
            issues={issues}
            professional={professional}
            onChange={(field, value) => {
              if (!manualFields.includes(field)) setManualFields([...manualFields, field]);
              setValues({ ...values, [field]: value });
            }}
          />
          {saved && (
            <Field label={t('changeReason')}>
              {(props) => (
                <Input
                  {...props}
                  value={reason}
                  maxLength={500}
                  onChange={(e) => setReason(e.target.value)}
                />
              )}
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={
                !allow('reporting.create') || !dirty || actions.busy || (!!saved && !reason.trim())
              }
            >
              {saved ? t('saveVersion') : t('saveDraft')}
            </Button>
            {target &&
              allow('reporting.review') &&
              ['draft', 'validated', 'missingData', 'validationFailed'].includes(status) && (
                <Button
                  variant="outline"
                  disabled={dirty || actions.busy}
                  onClick={() => void actions.run({ type: 'validate', ...target })}
                >
                  {t('validate')}
                </Button>
              )}
            {target && allow('reporting.review') && status === 'validated' && (
              <Button
                variant="outline"
                disabled={dirty || actions.busy}
                onClick={() => void actions.run({ type: 'review', ...target })}
              >
                {t('requestReview')}
              </Button>
            )}
            {target && allow('reporting.approve') && status === 'requiresReview' && (
              <Button
                variant="outline"
                disabled={dirty || actions.busy}
                onClick={() => void actions.run({ type: 'approve', ...target })}
              >
                {t('approve')}
              </Button>
            )}
            {target &&
              allow('reporting.export') &&
              ['internallyApproved', 'exported'].includes(status) &&
              (['csv', 'json'] as const).map((format) => (
                <Button
                  key={format}
                  variant="outline"
                  disabled={dirty || actions.busy}
                  onClick={() => void actions.run({ type: 'export', ...target, format })}
                >
                  {t('exportFormat', { format: format.toUpperCase() })}
                </Button>
              ))}
            {target && allow('reporting.approve') && status === 'exported' && (
              <Button
                variant="outline"
                disabled={dirty || actions.busy}
                onClick={() => void actions.run({ type: 'archive', ...target })}
              >
                {t('archiveReport')}
              </Button>
            )}
          </div>
        </form>
        <ActionFeedback feedback={actions.feedback} />
        {showPreview && <ReportPreview context={context} snapshot={{ values, traces }} />}
        {saved && status !== 'draft' && !dirty && (
          <ReportValidationPanel issues={issues} linkFields />
        )}
      </Card>
      {report && <ReportVersionHistory report={report} />}
    </div>
  );
}
