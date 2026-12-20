import { Prisma } from '../../../prisma/generated/client';
import { comparablePartyField } from '@/domain/finance/model';
import {
  account,
  category,
  party,
  FinanceFailure,
  type Scope,
  type Summary,
  type FinanceReadRepository,
  type FinanceRepository,
  type Command,
} from '@/server/finance/contracts';
import { digest, type Transaction } from './auth/storage';
import { writeAccessSuccess } from './access-audit';

const tables = {
  accounts: Prisma.sql`financial_accounts`,
  categories: Prisma.sql`transaction_categories`,
  counterparties: Prisma.sql`counterparties`,
};
const normalizedHash = (value: string) => digest(comparablePartyField(value));
const summary = { id: true, version: true, name: true, archived: true } as const;

export async function lockDirectory(tx: Transaction, cmd: Command) {
  if (cmd.action !== 'create') {
    await tx.$queryRaw`SELECT id FROM ${tables[cmd.resource]} WHERE company_id=${cmd.companyId}::uuid AND registration_id=${cmd.registrationId}::uuid AND id=${cmd.id}::uuid FOR UPDATE`;
  }
}

export function financeReads(
  tx: Transaction,
  { companyId, registrationId, resource }: Scope,
): FinanceReadRepository {
  return {
    page(archived, take, after) {
      return tx.$queryRaw`SELECT id,name,version,archived FROM ${tables[resource]}
WHERE company_id=${companyId}::uuid AND registration_id=${registrationId}::uuid AND archived=${archived}
${after ? Prisma.sql`AND (name,id)>(${after.name},${after.id}::uuid)` : Prisma.empty}
ORDER BY name,id LIMIT ${take}`;
    },
    async card(id) {
      const where = { companyId, registrationId, id };
      switch (resource) {
        case 'accounts': {
          // One statement keeps the version and opening on the same Read Committed snapshot.
          const [row] = await tx.$queryRaw<(Summary & Record<string, unknown>)[]>`
            SELECT a.id, a.name, a.version, a.archived, a.currency::text, a.type,
              a.bank, a.masked_number AS "maskedNumber", a.note,
              to_char(b.opening_date,'YYYY-MM-DD') AS "openingDate",
              b.amount::text AS "openingAmount", b.source
            FROM financial_accounts a
            JOIN opening_balances b ON (b.company_id,b.account_id)=(a.company_id,a.id)
            WHERE a.company_id=${companyId}::uuid AND a.registration_id=${registrationId}::uuid
              AND a.id=${id}::uuid`;
          if (!row) return null;
          const { id: accountId, archived, version, ...data } = row;
          return { id: accountId, archived, version, ...account.parse(data) };
        }
        case 'categories': {
          const row = await tx.transactionCategory.findFirst({
            where,
            select: { ...summary, direction: true },
          });
          if (!row) return null;
          const { id, archived, version, ...data } = row;
          return { id, archived, version, ...category.parse(data) };
        }
        case 'counterparties': {
          const row = await tx.counterparty.findFirst({
            where,
            select: {
              ...summary,
              role: true,
              type: true,
              registration: true,
              taxId: true,
              address: true,
              email: true,
              phone: true,
              contact: true,
              bankDetails: true,
              note: true,
            },
          });
          if (!row) return null;
          const { id, archived, version, ...data } = row;
          return { id, archived, version, ...party.omit({ allowDuplicate: true }).parse(data) };
        }
      }
    },
  };
}

export function financeWrites(
  tx: Transaction,
  command: Command,
  actorId: string,
  accessVersion: number,
): FinanceRepository {
  const { companyId, registrationId, jurisdiction } = command;
  const operation = 'finance.' + command.resource + '.' + command.action;
  const identity = { companyId, actorId, operation, key: command.key };
  const { resource } = command;
  return {
    ...financeReads(tx, command),
    async receipt() {
      const row = await tx.financeCommandReceipt.findUnique({
        where: { companyId_actorId_operation_key: identity },
        include: { event: { select: { correlationId: true } } },
      });
      return (
        row && {
          id: row.resultId,
          version: row.resultVersion,
          registrationId: row.registrationId,
          requestHash: row.requestHash,
          requiresConfirm: row.requiresConfirm,
          correlationId: row.event.correlationId,
        }
      );
    },
    async duplicate(name, taxId, except) {
      return !!(await tx.counterparty.findFirst({
        where: {
          companyId,
          registrationId,
          ...(except ? { id: { not: except } } : {}),
          OR: [
            { nameHash: normalizedHash(name) },
            ...(taxId ? [{ taxHash: normalizedHash(taxId) }] : []),
          ],
        },
        select: { id: true },
      }));
    },
    async used(id) {
      if (resource === 'counterparties') return false;
      return !!(await tx.transactionEntry.findFirst({
        where: {
          companyId,
          ...(resource === 'accounts' ? { accountId: id } : { categoryId: id }),
          transaction: { status: { not: 'cancelled' } },
        },
        select: { id: true },
      }));
    },
    async save(id, opening) {
      const cmd = command;
      const parent = { companyId, registrationId, jurisdiction, id };
      const where = {
        ...parent,
        archived: false,
        version: cmd.action === 'create' ? 0 : cmd.expectedVersion,
      };
      const increment = { version: { increment: 1 } };
      function check(result: { count: number }) {
        if (result.count !== 1) throw new FinanceFailure(409, 'conflict');
      }
      if (cmd.action === 'archive') {
        const args = { where, data: { ...increment, archived: true } };
        switch (cmd.resource) {
          case 'accounts':
            return check(await tx.financialAccount.updateMany(args));
          case 'categories':
            return check(await tx.transactionCategory.updateMany(args));
          case 'counterparties':
            return check(await tx.counterparty.updateMany(args));
        }
      }
      switch (cmd.resource) {
        case 'accounts': {
          const { name, type, currency, bank, maskedNumber, note } = cmd.data;
          const data = { name, type, currency, bank, maskedNumber, note };
          if (cmd.action === 'create')
            await tx.financialAccount.create({ data: { ...parent, ...data } });
          else
            check(await tx.financialAccount.updateMany({ where, data: { ...increment, ...data } }));
          if (opening) {
            const values = {
              openingDate: new Date(opening.openingDate),
              amount: opening.openingAmount,
              source: opening.source,
              authorId: actorId,
            };
            if (cmd.action === 'create')
              await tx.openingBalance.create({ data: { companyId, accountId: id, ...values } });
            else
              check(
                await tx.openingBalance.updateMany({
                  where: { companyId, accountId: id },
                  data: values,
                }),
              );
          }
          break;
        }
        case 'categories':
          if (cmd.action === 'create')
            await tx.transactionCategory.create({ data: { ...parent, ...cmd.data } });
          else
            check(
              await tx.transactionCategory.updateMany({
                where,
                data: { ...increment, ...cmd.data },
              }),
            );
          break;
        case 'counterparties': {
          const fields = party.omit({ allowDuplicate: true }).strip().parse(cmd.data);
          const data = {
            ...fields,
            nameHash: normalizedHash(fields.name),
            taxHash: fields.taxId ? normalizedHash(fields.taxId) : null,
          };
          if (cmd.action === 'create')
            await tx.counterparty.create({ data: { ...parent, ...data } });
          else check(await tx.counterparty.updateMany({ where, data: { ...increment, ...data } }));
        }
      }
    },
    async record(receipt, before, after) {
      const { id, version, correlationId, requestHash, requiresConfirm } = receipt;
      const balance = (opening: NonNullable<typeof after>) => ({
        openingDate: opening.openingDate,
        openingAmount: opening.openingAmount,
      });
      const event = await writeAccessSuccess(
        tx,
        { companyId, actorId, action: operation, correlationId },
        {
          registrationId,
          targetId: id,
          accessVersion,
          occurredAt: new Date(),
          changes: {
            fromVersion: version - 1,
            toVersion: version,
            ...(after ? { before: before ? balance(before) : null, after: balance(after) } : {}),
          },
        },
      );
      await tx.financeCommandReceipt.create({
        data: {
          ...identity,
          eventId: event.id,
          registrationId,
          requestHash,
          requiresConfirm,
          resultId: id,
          resultVersion: version,
        },
      });
    },
  };
}
