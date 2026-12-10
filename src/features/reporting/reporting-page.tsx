import { Suspense } from 'react';
import { getRegulatoryDocuments } from '@/features/regulatory-library/catalog.server';
import { reportingTemplates } from '@/features/reporting-templates/catalog';
import { ReportingWorkspace } from './components/ReportingWorkspace';
import type { ReportingSection } from './navigation';

export function ReportingPage({ section }: { section: ReportingSection }) {
  return (
    <Suspense>
      <ReportingWorkspace section={section} items={reportingTemplates(getRegulatoryDocuments())} />
    </Suspense>
  );
}
