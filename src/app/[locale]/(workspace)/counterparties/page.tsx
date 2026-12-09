import { CounterpartiesPage } from '@/features/counterparties/components/CounterpartiesPage';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  return <CounterpartiesPage create={(await searchParams).create === '1'} />;
}
