import { CounterpartiesPage } from '@/features/counterparties/components/CounterpartiesPage';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <CounterpartiesPage partyId={(await params).id} />;
}
