import type { Prisma } from '../../../prisma/generated/client';
import type { Database, Transaction } from './auth/storage';

type AuditContext = {
  action: string;
  correlationId: string;
  actorId?: string;
  companyId?: string;
};

export function writeAccessSuccess(
  tx: Transaction,
  context: AuditContext & { companyId: string },
  event: {
    targetId: string;
    registrationId?: string;
    accessVersion: number;
    occurredAt: Date;
    changes: Prisma.InputJsonObject;
  },
) {
  return tx.auditEvent.create({ data: { ...context, ...event, outcome: 'success' } });
}

export async function writeAccessDenial(db: Database, context: AuditContext, reason: string) {
  try {
    await db.auditEvent.create({
      data: { ...context, outcome: 'denied', reason, occurredAt: new Date() },
    });
  } catch {
    // Keep diagnostic output restricted to a technical code and correlation ID.
    console.error('access.audit_denial_unavailable', context.correlationId);
  }
}
