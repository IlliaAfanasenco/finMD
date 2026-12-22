import { z } from 'zod';

const uuid = z.uuid().toLowerCase();
const scope = { companyId: uuid, registrationId: uuid, jurisdiction: z.enum(['PMR', 'MOLDOVA']) };
const write = { ...scope, key: uuid };
const version = z.int().positive().max(2147483646);

export const maxDocumentBytes = 5 * 1024 * 1024;
export const documentMimes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export type DocumentMime = (typeof documentMimes)[number];

// The type comes from the file itself, never from the name or the browser.
export function sniffMime(bytes: Uint8Array): DocumentMime | undefined {
  const at = (offset: number, text: string) =>
    [...text].every((char, index) => bytes[offset + index] === char.charCodeAt(0));
  if (at(0, '%PDF-')) return 'application/pdf';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && at(1, 'PNG\r\n') && bytes[6] === 0x1a && bytes[7] === 0x0a)
    return 'image/png';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  return undefined;
}

export const documentName = z
  .string()
  .transform((value) =>
    value
      .normalize('NFC')
      .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
      .trim(),
  )
  .pipe(z.string().min(1).max(200));

export const documentCommand = z.discriminatedUnion('action', [
  z.strictObject({
    ...write,
    action: z.literal('upload'),
    name: documentName,
    entryId: uuid.optional(),
    invoiceId: uuid.optional(),
  }),
  z.strictObject({
    ...write,
    action: z.literal('link'),
    id: uuid,
    expectedVersion: version,
    entryId: uuid.optional(),
    invoiceId: uuid.optional(),
  }),
  z.strictObject({ ...write, action: z.literal('archive'), id: uuid, expectedVersion: version }),
]);
export type DocumentCommand = z.infer<typeof documentCommand>;

export const documentQuery = z.discriminatedUnion('view', [
  z.strictObject({
    ...scope,
    view: z.literal('list'),
    entryId: uuid.optional(),
    invoiceId: uuid.optional(),
  }),
  z.strictObject({ ...scope, view: z.literal('file'), id: uuid }),
]);
export type DocumentQuery = z.infer<typeof documentQuery>;

export type DocumentCard = {
  id: string;
  version: number;
  name: string;
  mime: DocumentMime;
  size: number;
  createdAt: string;
  archived: boolean;
  entryId: string | null;
  entryLabel: string | null;
  invoiceId: string | null;
  invoiceLabel: string | null;
};
export type DocumentFile = { name: string; mime: DocumentMime; content: Uint8Array };
export type DocumentResult = { id: string; version: number; correlationId: string };
