import { RegulatoryLibraryPage } from '@/features/regulatory-library/RegulatoryLibraryPage';
import { listRegulatoryRows } from '@/features/regulatory-library/catalog.server';

export const dynamic = 'force-dynamic';

export default async function Page() {
  return <RegulatoryLibraryPage rows={await listRegulatoryRows()} />;
}
