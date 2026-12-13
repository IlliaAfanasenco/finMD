import 'server-only';

import { createAccessManagementRepository } from '@/server/database/access-management-repository';
import { getDatabaseClient } from '@/server/database/connection';
import { createAccessManagementService } from './management';

export function executeAccessCommand(secret: string | undefined, input: unknown) {
  return createAccessManagementService(
    createAccessManagementRepository(getDatabaseClient()),
  ).execute(secret, input);
}
