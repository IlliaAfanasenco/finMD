import { z } from 'zod';
import type { EntryKind } from './lite-operations';

// An unfinished new entry survives a reload, for example when a phone frees the camera's tab.
const draftSchema = z.object({
  amount: z.string().max(40),
  description: z.string().max(200),
  comment: z.string().max(2000),
  categoryId: z.string().max(200),
  partyId: z.string().max(200),
  invoiceId: z.string().max(200),
  date: z.string().max(10),
  accountId: z.string().max(200).optional(),
  registrationId: z.string().max(200),
  documentIds: z.array(z.string().max(200)).max(20),
});
export type EntryDraft = z.infer<typeof draftSchema>;
export type DraftKey = { userId: string; companyId: string; kind: EntryKind };

const name = ({ userId, companyId, kind }: DraftKey) =>
  ['business-os:draft', userId, companyId, kind].join(':');

export function readDraft(key: DraftKey): EntryDraft | undefined {
  try {
    const stored = window.sessionStorage.getItem(name(key));
    return stored ? draftSchema.parse(JSON.parse(stored)) : undefined;
  } catch {
    return undefined;
  }
}

export function writeDraft(key: DraftKey, draft: EntryDraft) {
  try {
    if (draft.amount || draft.description || draft.comment || draft.documentIds.length)
      window.sessionStorage.setItem(name(key), JSON.stringify(draft));
    else window.sessionStorage.removeItem(name(key));
  } catch {
    // A draft is a convenience. The form keeps working without it.
  }
}

export function clearDraft(key: DraftKey) {
  try {
    window.sessionStorage.removeItem(name(key));
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
