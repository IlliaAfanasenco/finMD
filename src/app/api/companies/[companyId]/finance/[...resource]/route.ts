import type { NextRequest } from 'next/server';
import { authConfig } from '@/server/auth/config';
import { getDatabaseClient } from '@/server/database/connection';
import { createFinanceUnit } from '@/server/database/finance-unit';
import { financeRequest } from '@/server/finance/http';
import { journalRequest, journalResources } from '@/server/finance/journal-http';

export const dynamic = 'force-dynamic';
async function handle(
  request: NextRequest,
  { params }: { params: Promise<{ companyId: string; resource: string[] }> },
) {
  const { companyId, resource } = await params;
  if (journalResources.has(resource[0]))
    return journalRequest(request, companyId, resource, authConfig, getDatabaseClient);
  return financeRequest(request, companyId, resource, authConfig, () =>
    createFinanceUnit(getDatabaseClient()),
  );
}
export { handle as GET, handle as POST, handle as PATCH };
