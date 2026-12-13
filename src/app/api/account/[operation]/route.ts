import { type NextRequest } from 'next/server';
import { accountRequest } from '@/server/auth/http';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ operation: string }> };
async function handle(request: NextRequest, { params }: Context) {
  return accountRequest(request, (await params).operation);
}
export { handle as GET, handle as POST };
