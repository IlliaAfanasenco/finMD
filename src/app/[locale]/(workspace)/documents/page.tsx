import { DocumentsPage } from '@/features/documents/components/DocumentsPage';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ upload?: string }>;
}) {
  return <DocumentsPage upload={(await searchParams).upload === '1'} />;
}
