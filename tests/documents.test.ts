import { describe, expect, it } from 'vitest';
import { emptyFinance } from '@/domain/finance/model';
import { getFinanceWorkspace } from '@/features/finance/finance-data';
import { changeFinance } from '@/features/finance/finance-service';
import { listCompanies } from '@/features/companies/company.service';
import { listRecords } from '@/features/workspace-records/record.service';
import { documentProcessing, demoFile, checksum } from '@/features/document-processing/demo';
import { DocumentError, emptyMetadata, type BusinessDocument } from '@/features/documents/model';
import {
  DocumentService,
  mergeDocuments,
  projectDocuments,
} from '@/features/documents/document-service';
import { documentRelations, draftFromDocument } from '@/features/documents/financial-links';
import { filterDocuments, summarizeDocuments } from '@/features/documents/query';
import type { DocumentRepository } from '@/features/documents/storage';

const [company, other] = listCompanies([]);
const today = '2026-12-09';
const scope = {
  companyId: company.id,
  registrationId: company.id + '-pmr',
  jurisdiction: 'pmr' as const,
};
const context = {
  actor: 'Demo',
  today,
  at: today + 'T10:00:00.000Z',
  id: () => crypto.randomUUID(),
};
const legacy = listRecords(company, [], undefined, today);
const doc: BusinessDocument = {
  ...scope,
  id: 'new-document',
  uploadedAt: today + 'T10:00:00.000Z',
  metadata: {
    ...emptyMetadata,
    title: 'Receipt A',
    amount: '125.40',
    currency: 'PRB',
    date: today,
    category: 'receipt',
    tags: ['QA'],
    folder: 'Bills',
  },
  archived: false,
  favorite: true,
  processing: 'manual',
  status: 'processed',
  versions: [],
  activity: [],
};

describe('documents', () => {
  it('projects modified Phase 05 references and filters by company, collection, status and tags', () => {
    const initial = mergeDocuments(scope, legacy, [
      doc,
      { ...doc, id: 'foreign', companyId: other.id },
    ]);
    const reference = initial.find(({ id }) => id === 'demo-it-3');
    if (!reference) throw new Error('Missing fixture');
    const archive = { ...reference, archived: true };
    const merged = mergeDocuments(scope, legacy, [doc, archive]);
    const projected = projectDocuments(merged, legacy);
    expect(projected.find(({ id }) => id === archive.id)).toMatchObject({
      archived: true,
      registrationId: scope.registrationId,
      operationId: 'demo-it-2',
    });
    expect(initial.some(({ id }) => id === 'foreign')).toBe(false);
    expect(summarizeDocuments(merged, new Set(['demo-it-3'])).archived).toBe(1);
    expect(
      filterDocuments(
        merged,
        {
          query: 'receipt a',
          status: 'processed',
          folder: 'Bills',
          tag: 'QA',
          category: 'receipt',
          registration: scope.registrationId,
          mode: 'favorite',
        },
        new Set(),
        (value) => value,
        'en',
      ),
    ).toEqual([doc]);
  });

  it('reopens verified metadata, archives without deletion, and rejects stale or cross-company commands', async () => {
    let rows = [doc];
    const repository: DocumentRepository = {
      list: async () => rows,
      read: async () => undefined,
      async commit(change) {
        const updated = change(rows);
        rows = [updated];
        return updated;
      },
    };
    const service = new DocumentService(repository);
    const changed = await service.update(
      scope,
      doc,
      {
        action: 'save',
        partyIds: [],
        metadata: { ...doc.metadata, category: 'invoice' },
      },
      context.actor,
    );
    expect(changed.status).toBe('review');
    expect(changed.activity.map(({ type }) => type)).toEqual(['edited', 'categoryChanged']);
    await expect(
      service.update(scope, doc, { action: 'archive' }, context.actor),
    ).rejects.toMatchObject({ code: 'stale' });
    await expect(
      service.update(
        { ...scope, companyId: other.id },
        changed,
        { action: 'favorite' },
        context.actor,
      ),
    ).rejects.toMatchObject({ code: 'ownership' });
    await expect(
      service.update(scope, changed, { action: 'archive' }, context.actor),
    ).resolves.toMatchObject({ archived: true, id: doc.id });
    await expect(repository.list()).resolves.toHaveLength(1);
  });

  it('writes one exact draft through finance and prevents double counting or cross-registration links', () => {
    const rows = [...legacy, ...projectDocuments([doc], [])];
    const otherRegistration = {
      id: 'it-mdl-other',
      companyId: company.id,
      jurisdiction: 'moldova' as const,
      name: 'Secondary',
    };
    const initial = { ...emptyFinance, registrations: [otherRegistration] };
    const workspace = getFinanceWorkspace(company, rows, initial);
    const draft = draftFromDocument(workspace, doc, 'expense', 'bank');
    expect(draft).toMatchObject({
      amount: '125.40',
      status: 'draft',
      documentIds: [doc.id],
      registrationId: scope.registrationId,
    });
    const command = { entity: 'transactions' as const, value: draft, draftDocumentId: doc.id };
    const saved = changeFinance(initial, workspace, command, context);
    const refreshed = getFinanceWorkspace(company, rows, saved);
    expect(() => changeFinance(saved, refreshed, command, context)).toThrow('duplicate');
    expect(() => draftFromDocument(refreshed, doc, 'expense', 'bank')).toThrow('duplicate');
    expect(() =>
      draftFromDocument(workspace, { ...doc, status: 'review' }, 'expense', 'bank'),
    ).toThrow(DocumentError);
    const secondary = {
      ...doc,
      jurisdiction: 'moldova' as const,
      registrationId: otherRegistration.id,
    };
    expect(documentRelations(workspace, secondary).accounts).toEqual([]);
    const unrelated = getFinanceWorkspace(
      company,
      [...legacy, ...projectDocuments([secondary], [])],
      initial,
    );
    expect(() => changeFinance(initial, unrelated, command, context)).toThrow('ownership');
  });

  it('generates Mock OCR suggestions based on prepared bytes and leaves other files for manual input', async () => {
    const file = demoFile('MDL');
    const version = {
      id: 'sample',
      originalName: file.name,
      size: file.size,
      format: 'csv' as const,
      mediaType: file.type,
      addedAt: context.at,
      checksum: await checksum(await file.arrayBuffer()),
    };
    const mock = await documentProcessing.prepare('some-document', version);
    expect(mock).toMatchObject({
      mode: 'mock',
      suggestions: { amount: { value: '125.40' }, currency: { value: 'MDL' } },
    });
    expect(
      await documentProcessing.prepare('some-document', { ...version, checksum: '0'.repeat(64) }),
    ).toMatchObject({ mode: 'manual', status: 'manual' });
  });
});
