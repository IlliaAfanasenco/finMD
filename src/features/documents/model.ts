import { z } from 'zod';
import { isCalendarDate } from '@/domain/finance/calendar';
import { currencies, documentTypes, jurisdictions, moneyInput } from '@/domain/finance/model';

export const categories = [
  'receipt',
  'deliveryNote',
  'invoice',
  'statement',
  'payment',
  'act',
  'contract',
  'registration',
  'license',
  'employee',
  'taxReport',
  'financialReport',
  'statistics',
  'file',
] as const;
export const formats = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'docx', 'xlsx', 'csv', 'xml'] as const;
export const statuses = ['new', 'review', 'processed', 'invalid'] as const;
export const activityTypes = [
  'uploaded',
  'edited',
  'categoryChanged',
  'reviewed',
  'confirmed',
  'versionAdded',
  'archived',
  'restored',
  'favoriteChanged',
] as const;

export const metadataSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    category: z.string().trim().min(1).max(80),
    folder: z.string().trim().max(120),
    tags: z.array(z.string().trim().min(1).max(60)).max(25),
    number: z.string().trim().max(100),
    date: z.union([z.literal(''), z.string().refine(isCalendarDate)]),
    partyId: z.string().max(200),
    amount: z.union([z.literal(''), moneyInput]),
    currency: z.union([z.literal(''), z.enum(currencies)]),
    comments: z.string().trim().max(2000),
  })
  .refine(({ amount, currency }) => !amount || Boolean(currency));

export const emptyMetadata: Metadata = {
  title: '',
  category: 'file',
  folder: '',
  tags: [],
  number: '',
  date: '',
  partyId: '',
  amount: '',
  currency: '',
  comments: '',
};
export type Metadata = z.infer<typeof metadataSchema>;
export type Format = (typeof formats)[number];
export type DocumentStatus = (typeof statuses)[number];
export type ActivityType = (typeof activityTypes)[number];

export type DocumentScope = {
  companyId: string;
  registrationId: string;
  jurisdiction: (typeof jurisdictions)[number];
};
export type DocumentVersion = {
  id: string;
  originalName: string;
  format: Format;
  mediaType: string;
  size: number;
  checksum: string;
  addedAt: string;
};
export type DocumentActivity = { id: string; type: ActivityType; at: string; actor: string };
export type BusinessDocument = DocumentScope & {
  ownerId?: string;
  id: string;
  metadata: Metadata;
  uploadedAt: string;
  status: DocumentStatus;
  processing: 'manual' | 'mockReady' | 'failed';
  archived: boolean;
  favorite: boolean;
  versions: DocumentVersion[];
  activity: DocumentActivity[];
};

export type DocumentErrorCode =
  | 'missing'
  | 'storage'
  | 'size'
  | 'format'
  | 'invalid'
  | 'duplicate'
  | 'cancelled'
  | 'ownership'
  | 'locked'
  | 'stale'
  | 'opening'
  | 'denied';
export class DocumentError extends Error {
  constructor(
    readonly code: DocumentErrorCode,
    readonly duplicateId?: string,
  ) {
    super(code);
  }
}

export function sameScope(left: DocumentScope, right: DocumentScope) {
  return (
    left.companyId === right.companyId &&
    left.registrationId === right.registrationId &&
    left.jurisdiction === right.jurisdiction
  );
}

export function financeDocumentType(category: string) {
  return documentTypes.find((type) => type === category) ?? 'file';
}

export function documentHref(id: string) {
  return '/documents/' + encodeURIComponent(id);
}
