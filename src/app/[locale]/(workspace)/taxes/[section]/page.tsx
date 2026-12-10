import { notFound } from 'next/navigation';
import { ReportingPage } from '@/features/reporting/reporting-page';
import { reportingSections } from '@/features/reporting/navigation';

export function generateStaticParams() {
  return reportingSections
    .filter((section) => section !== 'overview')
    .map((section) => ({ section }));
}

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const current = reportingSections.find((name) => name !== 'overview' && name === section);
  if (!current) notFound();
  return <ReportingPage section={current} />;
}
