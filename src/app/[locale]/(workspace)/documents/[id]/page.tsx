import { DocumentReviewPage } from '@/features/documents/components/DocumentReviewPage';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <DocumentReviewPage id={(await params).id} />;
}
