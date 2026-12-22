import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Permission } from '@/domain/access/permissions';
import { writeAccessSuccess } from '@/server/database/access-audit';
import type { Database } from '@/server/database/auth/storage';
import { documentRepository } from '@/server/database/document-repository';
import { runFinance } from '@/server/database/finance-unit';
import { FinanceFailure } from './contracts';
import {
  documentCommand,
  documentQuery,
  maxDocumentBytes,
  sniffMime,
  type DocumentResult,
} from './document-contracts';
import { businessDate } from './journal-service';

const permissions: Record<'upload' | 'link' | 'archive', Permission[]> = {
  upload: ['finance.create'],
  link: ['finance.update'],
  archive: ['finance.archive'],
};

function parse<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input);
  if (!result.success || JSON.stringify(result.data).includes('\\u0000'))
    throw new FinanceFailure(400, 'invalid');
  return result.data;
}

export function createDocumentQueryService(db: Database) {
  return async (secret: string, input: unknown) => {
    const q = parse(documentQuery, input);
    const request = { scope: q, required: [], action: 'finance.documents.read' };
    return runFinance(db, secret, request, async (tx) => {
      const repo = documentRepository(tx, q);
      if (q.view === 'list') return { items: await repo.list(q), today: businessDate(new Date()) };
      const file = await repo.file(q.id);
      if (!file) throw new FinanceFailure(404, 'denied');
      return file;
    });
  };
}

export function createDocumentCommandService(db: Database, clock = () => new Date()) {
  return async (secret: string, input: unknown, content?: Buffer): Promise<DocumentResult> => {
    const cmd = parse(documentCommand, input);
    const operation = 'finance.documents.' + cmd.action;
    let sha256 = '';
    let mime: ReturnType<typeof sniffMime>;
    if (cmd.action === 'upload') {
      if (!content || !content.length || content.length > maxDocumentBytes)
        throw new FinanceFailure(400, 'invalid');
      mime = sniffMime(content);
      if (!mime) throw new FinanceFailure(400, 'invalid');
      sha256 = createHash('sha256').update(content).digest('hex');
    }
    const requestHash = createHash('sha256')
      .update(JSON.stringify(cmd) + sha256)
      .digest('hex');
    const request = { scope: cmd, required: [...permissions[cmd.action]], action: operation };
    return runFinance(db, secret, request, async (tx, actorId, access) => {
      const { companyId, registrationId } = cmd;
      const repo = documentRepository(tx, cmd);
      const identity = { companyId, actorId, operation, key: cmd.key };
      const prior = await tx.financeCommandReceipt.findUnique({
        where: { companyId_actorId_operation_key: identity },
        include: { event: { select: { correlationId: true } } },
      });
      if (prior) {
        if (prior.registrationId !== registrationId || prior.requestHash !== requestHash)
          throw new FinanceFailure(409, 'conflict');
        return {
          id: prior.resultId,
          version: prior.resultVersion,
          correlationId: prior.event.correlationId,
        };
      }
      const now = clock();
      async function links() {
        if (cmd.action === 'archive') return {};
        if (cmd.entryId && cmd.invoiceId) throw new FinanceFailure(400, 'invalid');
        const transactionId = cmd.entryId ? await repo.transactionOfEntry(cmd.entryId) : undefined;
        if (cmd.entryId && !transactionId) throw new FinanceFailure(404, 'denied');
        if (cmd.invoiceId && !(await repo.invoiceExists(cmd.invoiceId)))
          throw new FinanceFailure(404, 'denied');
        return { transactionId, invoiceId: cmd.invoiceId };
      }
      let result: { id: string; version: number };
      if (cmd.action === 'upload') {
        if (!content || !mime) throw new FinanceFailure(400, 'invalid');
        result = await repo.create({
          name: cmd.name,
          mime,
          content,
          sha256,
          ...(await links()),
          authorId: actorId,
          now,
        });
      } else {
        const current = await repo.lock(cmd.id);
        if (!current) throw new FinanceFailure(404, 'denied');
        if (current.version !== cmd.expectedVersion) throw new FinanceFailure(409, 'conflict');
        if (current.archived) throw new FinanceFailure(422, 'locked');
        const change = cmd.action === 'archive' ? { archived: true } : await links();
        if (cmd.action === 'link' && !cmd.entryId && !cmd.invoiceId)
          throw new FinanceFailure(400, 'invalid');
        if (!(await repo.update(cmd.id, cmd.expectedVersion, change)))
          throw new FinanceFailure(409, 'conflict');
        result = { id: cmd.id, version: cmd.expectedVersion + 1 };
      }
      const correlationId = randomUUID();
      const event = await writeAccessSuccess(
        tx,
        { companyId, actorId, action: operation, correlationId },
        {
          registrationId,
          targetId: result.id,
          accessVersion: access.version,
          occurredAt: now,
          changes: { fromVersion: result.version - 1, toVersion: result.version },
        },
      );
      await tx.financeCommandReceipt.create({
        data: {
          ...identity,
          eventId: event.id,
          registrationId,
          requestHash,
          requiresConfirm: false,
          resultId: result.id,
          resultVersion: result.version,
        },
      });
      return { ...result, correlationId };
    });
  };
}
