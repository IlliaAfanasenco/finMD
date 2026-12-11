import { useId, type ComponentProps, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { FormField } from '@/components/forms/Fields';
import { Link } from '@/i18n/navigation';
import { Badge, type StatusTone } from '@/components/ui/Badge';
import type { ReportDraft, ReportingStatus } from '@/domain/reporting/model';
import { reportingHref, type ReportingSection } from '../navigation';

export function Field({
  children,
  ...props
}: Omit<ComponentProps<typeof FormField>, 'id'> & { id?: string }) {
  const id = useId();
  return (
    <FormField {...props} id={props.id ?? id}>
      {children}
    </FormField>
  );
}
export function ReportLink({
  report,
  section = 'builder',
  children,
}: {
  report: ReportDraft;
  section?: ReportingSection;
  children: ReactNode;
}) {
  return (
    <Link
      className="font-medium text-primary underline-offset-4 hover:underline"
      href={reportingHref(section, {
        registration: report.context.registrationId,
        period: report.context.periodId,
        report: report.id,
      })}
    >
      {children}
    </Link>
  );
}
const statusTones: Record<ReportingStatus, StatusTone> = {
  notStarted: 'neutral',
  draft: 'neutral',
  missingData: 'warning',
  validationFailed: 'error',
  requiresReview: 'warning',
  validated: 'primary',
  internallyApproved: 'success',
  exported: 'info',
  archived: 'neutral',
};
export function StatusBadge({ status }: { status: ReportingStatus }) {
  const t = useTranslations('Reporting');
  return <Badge tone={statusTones[status]}>{t(`status.${status}`)}</Badge>;
}
export function ActionFeedback({ feedback }: { feedback?: { failed: boolean; message: string } }) {
  return feedback ? (
    <p
      className={feedback.failed ? 'text-sm text-error' : 'text-sm text-muted-foreground'}
      role={feedback.failed ? 'alert' : 'status'}
    >
      {feedback.message}
    </p>
  ) : null;
}
