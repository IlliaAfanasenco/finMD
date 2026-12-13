import { createInvitationService } from '@/server/access/invitations';
import { mailpit } from '@/server/auth/email';
import { createAccessManagementRepository } from '@/server/database/access-management-repository';
import type { NextRequest } from 'next/server';
import { accessRequest, accessMutation } from '@/server/access/http';
import { createAuthorizationService } from '@/server/access/service';
import { authConfig } from '@/server/auth/config';
import { createAccessRepository } from '@/server/database/access-repository';
import { getDatabaseClient } from '@/server/database/connection';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ resource: string[] }> },
) {
  const { resource } = await params;
  return accessRequest(
    request,
    resource,
    () => authConfig().cookie,
    () => createAuthorizationService(createAccessRepository(getDatabaseClient())),
  );
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ resource: string[] }> },
) {
  return accessMutation(request, (await params).resource, authConfig, (config, secret, input) =>
    createInvitationService(
      createAccessManagementRepository(getDatabaseClient(), mailpit(config)),
    ).execute(secret, input),
  );
}
