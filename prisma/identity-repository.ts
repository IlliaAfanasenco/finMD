import { z } from 'zod';
import type { IdentityReader } from '../src/domain/access/identity-reader.ts';
import type { Prisma, PrismaClient } from './generated/client.ts';

const userId = z.uuid();

export function createIdentityRepository(db: Pick<PrismaClient, 'user'>): IdentityReader {
  async function findUser(where: Prisma.UserWhereUniqueInput) {
    const row = await db.user.findUnique({
      where,
      select: { id: true, email: true, disabledAt: true },
    });

    return row ? { id: row.id, email: row.email, active: row.disabledAt === null } : undefined;
  }

  return {
    async user(id) {
      return userId.safeParse(id).success ? findUser({ id }) : undefined;
    },
    findByEmail(email) {
      return findUser({ email: email.trim().toLowerCase() });
    },
  };
}
