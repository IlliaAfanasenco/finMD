import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';
import {
  emptyFinance,
  type FinanceState,
  type FinancialTransaction,
  type Invoice,
} from '@/domain/finance/model';
import { emptyMetadata, type BusinessDocument } from '@/features/documents/model';
import { documentLinks, liteDocuments } from '@/features/lite-documents/lite-documents';
import { findParty, liteInvoices } from '@/features/lite-invoices/lite-invoices';
import {
  clearDraft,
  readDraft,
  writeDraft,
  type EntryDraft,
} from '@/features/lite-operations/draft';

const today = '2026-12-20';
const tx = (id: string, fields: Partial<FinancialTransaction>): FinancialTransaction => ({
  id,
  number: id,
  description: id,
  companyId: 'c',
  registrationId: 'pmr',
  currency: 'PRB',
  type: 'expense',
  direction: 'expense',
  status: 'posted',
  amount: '10.00',
  accountId: 'bank',
  date: today,
  documentIds: [],
  comment: '',
  purpose: '',
  ...fields,
});
const bill = (id: string, fields: Partial<Invoice> = {}): Invoice => ({
  id,
  companyId: 'c',
  registrationId: 'pmr',
  currency: 'PRB',
  number: id,
  date: '2026-12-01',
  due: '2026-12-25',
  direction: 'incoming',
  state: 'issued',
  partyId: 'p',
  items: [{ description: 'x', quantity: '1', price: '100.00' }],
  note: '',
  documentIds: [],
  ...fields,
});
const document = (id: string, fields: Partial<BusinessDocument> = {}): BusinessDocument => ({
  id,
  companyId: 'c',
  registrationId: 'pmr',
  jurisdiction: 'pmr',
  metadata: { ...emptyMetadata, title: id + '.jpg' },
  uploadedAt: today + 'T10:00:00.000Z',
  status: 'new',
  processing: 'manual',
  archived: false,
  favorite: false,
  versions: [],
  activity: [],
  ...fields,
});
const state: FinanceState = {
  ...emptyFinance,
  transactions: [
    tx('lunch', { documentIds: ['used'] }),
    tx('void', { status: 'cancelled', documentIds: ['free'] }),
    tx('part', { amount: '40.00' }),
  ],
  invoices: [
    bill('late', { due: '2026-12-17' }),
    bill('soon'),
    bill('draft', { state: 'draft' }),
    bill('full', { items: [{ description: 'x', quantity: '1', price: '40.00' }] }),
    bill('customer', { direction: 'outgoing', documentIds: ['invoiced'] }),
    bill('other', { registrationId: 'moldova', currency: 'MDL' }),
  ],
  payments: [{ id: 'pay', companyId: 'c', invoiceId: 'full', transactionId: 'part' }],
};

describe('Lite documents', () => {
  const rows = [
    document('used'),
    document('free'),
    document('invoiced'),
    document('gone', { archived: true }),
    document('elsewhere', { registrationId: 'moldova' }),
  ];
  const ids = (unlinked: boolean, query = '') =>
    liteDocuments(rows, state, 'pmr', { query, unlinked }).map(({ document }) => document.id);

  it('shows one registration and treats only live records as links', () => {
    expect(ids(false)).toEqual(['used', 'free', 'invoiced']);
    expect(ids(true)).toEqual(['free']);
    expect(documentLinks(state)('free').transactions).toEqual([]);
  });

  it('finds a document by its title or the linked record', () => {
    expect(ids(false, 'LUNCH')).toEqual(['used']);
    expect(ids(false, 'free.jpg')).toEqual(['free']);
  });
});

describe('Lite invoices', () => {
  it('separates open, draft and paid invoices of one side and registration', () => {
    const { open, total, drafts, paid } = liteInvoices(state, 'pmr', 'toPay', today);
    expect(open.map(({ invoice, overdueDays }) => [invoice.id, overdueDays])).toEqual([
      ['late', 3],
      ['soon', 0],
    ]);
    expect(total).toBe(20000n);
    expect(drafts.map(({ invoice }) => invoice.id)).toEqual(['draft']);
    expect(paid.map(({ invoice }) => invoice.id)).toEqual(['full']);
    expect(
      liteInvoices(state, 'pmr', 'toReceive', today).open.map(({ invoice }) => invoice.id),
    ).toEqual(['customer']);
  });

  it('reuses a counterparty typed with another case, only within reach', () => {
    const party = (id: string, name: string, registrationId?: string) => ({
      id,
      companyId: 'c',
      registrationId,
      name,
      role: 'both' as const,
      type: 'organization' as const,
      jurisdiction: 'pmr' as const,
      registration: '',
      taxId: '',
      address: '',
      email: '',
      phone: '',
      contact: '',
      bankDetails: '',
      note: '',
      documentIds: [],
      archived: false,
    });
    const parties = { ...state, parties: [party('a', 'Cloud Ltd'), party('b', 'Far', 'moldova')] };
    expect(findParty(parties, 'pmr', '  cloud LTD ')?.id).toBe('a');
    expect(findParty(parties, 'pmr', 'Far')).toBeUndefined();
  });
});

describe('entry drafts', () => {
  const values = new Map<string, string>();
  beforeEach(() => {
    values.clear();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const key = { userId: 'owner', companyId: 'c', kind: 'expense' as const };
  const draft: EntryDraft = {
    amount: '12,50',
    description: '',
    comment: '',
    categoryId: '',
    partyId: '',
    invoiceId: '',
    date: today,
    registrationId: 'pmr',
    documentIds: [],
  };

  it('keeps a draft per person, company and kind until it is cleared', () => {
    writeDraft(key, draft);
    expect(readDraft(key)).toEqual(draft);
    expect(readDraft({ ...key, kind: 'income' })).toBeUndefined();
    expect(readDraft({ ...key, userId: 'auditor' })).toBeUndefined();
    clearDraft(key);
    expect(readDraft(key)).toBeUndefined();
  });

  it('forgets an empty entry and ignores damaged or unavailable storage', () => {
    writeDraft(key, draft);
    writeDraft(key, { ...draft, amount: '' });
    expect(values.size).toBe(0);
    values.set('business-os:draft:owner:c:expense', '{"amount":');
    expect(readDraft(key)).toBeUndefined();
    vi.stubGlobal('window', {});
    expect(() => writeDraft(key, draft)).not.toThrow();
    expect(readDraft(key)).toBeUndefined();
  });
});

describe('messages', () => {
  it('localizes the same keys in every language', () => {
    const keys = (value: unknown, path = ''): string[] =>
      value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, item]) => keys(item, path + '.' + key))
        : [path];
    for (const messages of [ro, ru]) {
      expect(keys(messages.LiteDocuments)).toEqual(keys(en.LiteDocuments));
      expect(keys(messages.LiteInvoices)).toEqual(keys(en.LiteInvoices));
      expect(keys(messages.LiteOperations)).toEqual(keys(en.LiteOperations));
    }
  });
});
