import { Prisma } from '../../../prisma/generated/client';
import type { DocumentCard, DocumentFile, DocumentMime } from '@/server/finance/document-contracts';
import { orderedId } from './journal-repository';
import type { FinanceScope } from './finance-unit';
import type { Transaction } from './auth/storage';

// Metadata only: the file itself is read by a separate query.
const columns = Prisma.sql`
  d.id, d.version, d.name, d.mime, d.size, d.archived,
  to_char(d.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt",
  (SELECT e.id FROM transaction_entries e WHERE (e.company_id,e.transaction_id)=(d.company_id,d.transaction_id)
     ORDER BY e.direction DESC LIMIT 1) AS "entryId",
  CASE WHEN t.id IS NULL THEN NULL ELSE t.number || ' · ' || t.description END AS "entryLabel",
  d.invoice_id AS "invoiceId", i.number AS "invoiceLabel"`;
const joins = Prisma.sql`FROM documents d
  LEFT JOIN financial_transactions t ON (t.company_id,t.id)=(d.company_id,d.transaction_id)
  LEFT JOIN invoices i ON (i.company_id,i.id)=(d.company_id,d.invoice_id)`;

export function documentRepository(tx: Transaction, { companyId, registrationId }: FinanceScope) {
  const scoped = Prisma.sql`d.company_id=${companyId}::uuid AND d.registration_id=${registrationId}::uuid`;
  return {
    list(filter: { entryId?: string; invoiceId?: string }) {
      return tx.$queryRaw<DocumentCard[]>`SELECT ${columns} ${joins} WHERE ${scoped}
        ${filter.invoiceId ? Prisma.sql`AND d.invoice_id=${filter.invoiceId}::uuid` : Prisma.empty}
        ${
          filter.entryId
            ? Prisma.sql`AND d.transaction_id=(SELECT e.transaction_id FROM transaction_entries e
                WHERE e.company_id=${companyId}::uuid AND e.id=${filter.entryId}::uuid)`
            : Prisma.empty
        }
        ORDER BY d.created_at DESC, d.id DESC LIMIT 200`;
    },
    async card(id: string) {
      const [row] = await tx.$queryRaw<
        DocumentCard[]
      >`SELECT ${columns} ${joins} WHERE ${scoped} AND d.id=${id}::uuid`;
      return row;
    },
    async file(id: string): Promise<DocumentFile | undefined> {
      const row = await tx.document.findFirst({
        where: { companyId, registrationId, id },
        select: { name: true, mime: true, content: true },
      });
      return row
        ? { name: row.name, mime: row.mime as DocumentMime, content: row.content }
        : undefined;
    },
    // An entry id belongs to one registration; its transaction is what the document links to.
    async transactionOfEntry(entryId: string) {
      const [row] = await tx.$queryRaw<{ transactionId: string }[]>`
        SELECT e.transaction_id AS "transactionId" FROM transaction_entries e
        WHERE e.company_id=${companyId}::uuid AND e.registration_id=${registrationId}::uuid
          AND e.id=${entryId}::uuid`;
      return row?.transactionId;
    },
    async invoiceExists(invoiceId: string) {
      return (
        (await tx.invoice.count({ where: { companyId, registrationId, id: invoiceId } })) === 1
      );
    },
    async lock(id: string) {
      const [row] = await tx.$queryRaw<{ version: number; archived: boolean }[]>`
        SELECT d.version, d.archived FROM documents d WHERE ${scoped} AND d.id=${id}::uuid FOR UPDATE`;
      return row;
    },
    async create(input: {
      name: string;
      mime: DocumentMime;
      content: Buffer;
      sha256: string;
      transactionId?: string;
      invoiceId?: string;
      authorId: string;
      now: Date;
    }) {
      const id = orderedId(+input.now);
      await tx.document.create({
        data: {
          id,
          companyId,
          registrationId,
          name: input.name,
          mime: input.mime,
          size: input.content.length,
          sha256: input.sha256,
          content: new Uint8Array(input.content),
          transactionId: input.transactionId,
          invoiceId: input.invoiceId,
          authorId: input.authorId,
        },
      });
      return { id, version: 1 };
    },
    async update(
      id: string,
      expectedVersion: number,
      data: { archived?: boolean; transactionId?: string; invoiceId?: string },
    ) {
      const result = await tx.document.updateMany({
        where: { companyId, registrationId, id, version: expectedVersion },
        data: { ...data, version: expectedVersion + 1 },
      });
      return result.count === 1;
    },
  };
}
