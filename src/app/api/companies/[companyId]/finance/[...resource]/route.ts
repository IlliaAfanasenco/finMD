import type { NextRequest } from 'next/server';
import { authConfig } from '@/server/auth/config';
import { getDatabaseClient } from '@/server/database/connection';
import { createFinanceUnit } from '@/server/database/finance-unit';
import { financeRequest } from '@/server/finance/http';
import { accountingRequest } from '@/server/finance/accounting-http';
import { documentRequest } from '@/server/finance/document-http';
import { exportRequest } from '@/server/finance/export-http';
import { invoiceRequest } from '@/server/finance/invoice-http';
import { callerKey, kindOf, takeToken } from '@/server/rate-limit';
import { journalRequest, journalResources } from '@/server/finance/journal-http';

export const dynamic = 'force-dynamic';
async function handle(
  request: NextRequest,
  { params }: { params: Promise<{ companyId: string; resource: string[] }> },
) {
  const { companyId, resource } = await params;
  // Without a session cookie the handlers answer 401 on their own; the limit is per signed-in caller.
  let secret: string | undefined;
  try {
    secret = request.cookies.get(authConfig().cookie)?.value;
  } catch {
    // A missing configuration is reported by the handlers below.
  }
  if (secret) {
    const taken = takeToken(callerKey(secret), kindOf(request.method));
    if (!taken.ok)
      return Response.json(
        { code: 'limited' },
        {
          status: 429,
          headers: { 'Retry-After': String(taken.retryAfter), 'Cache-Control': 'no-store' },
        },
      );
  }
  if (resource[0] === 'export')
    return exportRequest(request, companyId, resource, authConfig, getDatabaseClient);
  if (resource[0] === 'documents')
    return documentRequest(request, companyId, resource, authConfig, getDatabaseClient);
  if (resource[0] === 'accounting')
    return accountingRequest(request, companyId, resource, authConfig, getDatabaseClient);
  if (resource[0] === 'invoices')
    return invoiceRequest(request, companyId, resource, authConfig, getDatabaseClient);
  if (journalResources.has(resource[0]))
    return journalRequest(request, companyId, resource, authConfig, getDatabaseClient);
  return financeRequest(request, companyId, resource, authConfig, () =>
    createFinanceUnit(getDatabaseClient()),
  );
}
export { handle as GET, handle as POST, handle as PATCH };
