import { InvoicesPage } from '@/features/invoices/components/InvoicesPage';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ record?: string; party?: string }>;
}) {
  const { record, party } = await searchParams;
  return <InvoicesPage record={record} party={party} />;
}
