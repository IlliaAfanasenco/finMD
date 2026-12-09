import { getRegulatoryDocuments } from '@/features/regulatory-library/catalog.server';
import { ReportingTemplateCatalog } from '@/features/reporting-templates/ReportingTemplateCatalog';
import { reportingTemplates } from '@/features/reporting-templates/catalog';

export default function Page() {
  return <ReportingTemplateCatalog items={reportingTemplates(getRegulatoryDocuments())} />;
}
