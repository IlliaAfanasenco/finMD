import { TransactionsPage } from '@/features/transactions/components/TransactionsPage';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ record?: string; category?: string; account?: string; party?: string }>;
}) {
  const values = await searchParams;
  return (
    <TransactionsPage
      module="expenses"
      record={values.record}
      category={values.category}
      account={values.account}
      party={values.party}
    />
  );
}
