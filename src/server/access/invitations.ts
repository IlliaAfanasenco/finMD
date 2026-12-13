import { z } from 'zod';
import { AuthFailure, token } from '@/server/auth/policy';
import {
  publicCommands,
  type AccessManagementRepository,
  type AccessCommandResult,
} from './management';

export interface InvitationRepository extends AccessManagementRepository {
  accept(secret: string, token: string): Promise<AccessCommandResult>;
}

const commands = z.discriminatedUnion('operation', [
  publicCommands,
  z.strictObject({ operation: z.literal('invitation.accept'), token }),
]);

export function createInvitationService(repository: InvitationRepository) {
  return {
    async execute(secret: string | undefined, input: unknown) {
      if (!secret) throw new AuthFailure(401, 'denied');
      const parsed = commands.safeParse(input);
      if (!parsed.success) throw new AuthFailure(400, 'invalid');
      return parsed.data.operation === 'invitation.accept'
        ? repository.accept(secret, parsed.data.token)
        : repository.execute(secret, parsed.data);
    },
  };
}
