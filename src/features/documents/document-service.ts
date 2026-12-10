import {
  DocumentClassificationService,
  ReviewWorkflow,
  type ReviewAction,
} from '@/features/document-processing/model';
import { documentProcessing } from '@/features/document-processing/demo';
import { localDate } from '@/domain/finance/calendar';
import type { WorkspaceRecord } from '@/features/workspace-records/record.service';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import {
  DocumentError,
  emptyMetadata,
  financeDocumentType,
  metadataSchema,
  sameScope,
  type ActivityType,
  type BusinessDocument,
  type DocumentScope,
  type Metadata,
} from './model';
import { prepareFile } from './files';
import type { DocumentRepository } from './storage';

function event(type: ActivityType, actor: string) {
  return { id: crypto.randomUUID(), type, actor, at: new Date().toISOString() };
}

export class DocumentService {
  constructor(private readonly repository: DocumentRepository) {}

  async upload(input: {
    file: File;
    scope: DocumentScope;
    actor: string;
    signal: AbortSignal;
    progress: (value: number) => void;
    previous?: BusinessDocument;
    ownerId?: string;
    intent?: 'receipt' | 'review';
    authorize?: () => boolean;
  }) {
    const { file, scope, actor, signal, progress, previous } = input;
    const { version, bytes } = await prepareFile(file, signal, progress);
    const id = previous?.id ?? crypto.randomUUID();
    const job = await documentProcessing.prepare(id, version);
    progress(90);
    const result = await this.repository.commit(
      (rows) => {
        if (input.authorize && !input.authorize()) throw new DocumentError('denied');
        const duplicate = rows.find(
          (row) =>
            sameScope(row, scope) &&
            row.versions.some((item) => item.checksum === version.checksum),
        );
        if (duplicate) throw new DocumentError('duplicate', duplicate.id);

        const processing =
          job.status === 'ready' ? 'mockReady' : job.status === 'failed' ? 'failed' : 'manual';
        const status =
          job.status === 'ready' ? 'review' : job.status === 'failed' ? 'invalid' : 'new';
        if (previous) {
          const current = this.current(rows, scope, previous);
          if (current.archived) throw new DocumentError('locked');
          return {
            ...current,
            processing,
            status: job.status === 'failed' ? 'invalid' : 'review',
            versions: [...current.versions, version],
            activity: [...current.activity, event('versionAdded', actor)],
          };
        }
        const title = file.name.trim().slice(0, 200);
        const category =
          input.intent === 'receipt'
            ? 'receipt'
            : (new DocumentClassificationService().suggest(job) ?? 'file');
        const metadata = metadataSchema.safeParse({ ...emptyMetadata, title, category });
        if (!metadata.success) throw new DocumentError('invalid');
        return {
          ...scope,
          id,
          uploadedAt: version.addedAt,
          ownerId: input.ownerId,
          metadata: metadata.data,
          processing,
          status: input.intent === 'review' && status !== 'invalid' ? 'review' : status,
          archived: false,
          favorite: false,
          versions: [version],
          activity: [
            event('uploaded', actor),
            ...(input.intent === 'review' && status !== 'invalid'
              ? [event('reviewed', actor)]
              : []),
          ],
        };
      },
      { id: version.id, bytes },
      signal,
    );
    progress(100);
    return result;
  }

  update(
    scope: DocumentScope,
    previous: BusinessDocument,
    command:
      | { action: ReviewAction; metadata: Metadata; partyIds: readonly string[] }
      | { action: 'archive' | 'favorite' },
    actor: string,
    authorize?: () => boolean,
  ) {
    return this.repository.commit((rows) => {
      if (authorize && !authorize()) throw new DocumentError('denied');
      const current = this.current(rows, scope, previous);
      const append = (...types: ActivityType[]) => [
        ...current.activity,
        ...types.map((type) => event(type, actor)),
      ];
      if (command.action === 'archive')
        return {
          ...current,
          archived: !current.archived,
          activity: append(current.archived ? 'restored' : 'archived'),
        };
      if (command.action === 'favorite')
        return { ...current, favorite: !current.favorite, activity: append('favoriteChanged') };
      if (current.archived) throw new DocumentError('locked');
      if (!('metadata' in command)) throw new DocumentError('invalid');
      const result = metadataSchema.safeParse(command.metadata);
      if (!result.success) throw new DocumentError('invalid');
      const metadata = result.data;
      if (
        metadata.partyId &&
        !command.partyIds.includes(metadata.partyId) &&
        metadata.partyId !== current.metadata.partyId
      )
        throw new DocumentError('ownership');

      const changed = JSON.stringify(metadata) !== JSON.stringify(current.metadata);
      const actions: ActivityType[] = [];
      if (changed) actions.push('edited');
      if (metadata.category !== current.metadata.category) actions.push('categoryChanged');
      if (command.action === 'confirm') actions.push('reviewed', 'confirmed');
      if (command.action === 'requestReview' || command.action === 'flagError')
        actions.push('reviewed');
      return {
        ...current,
        metadata,
        status: ReviewWorkflow.status(current.status, command.action, changed),
        activity: append(...actions),
      };
    });
  }

  private current(
    rows: readonly BusinessDocument[],
    scope: DocumentScope,
    previous: BusinessDocument,
  ) {
    const row = rows.find(({ id }) => id === previous.id);
    // Phase 05 records begin as references and gain persisted metadata on first modification.
    if (!row && previous.activity.length) throw new DocumentError('missing');
    const current = row ?? previous;
    if (!sameScope(current, scope)) throw new DocumentError('ownership');
    if (row && row.activity.at(-1)?.id !== previous.activity.at(-1)?.id)
      throw new DocumentError('stale');
    return current;
  }
}

export function mergeDocuments(
  scope: DocumentScope,
  legacy: readonly WorkspaceRecord[],
  rows: readonly BusinessDocument[],
) {
  const documents = new Map(
    legacy.flatMap((row): [string, BusinessDocument][] =>
      row.kind === 'document' && row.companyId === scope.companyId
        ? [
            [
              row.id,
              {
                ...scope,
                id: row.id,
                ownerId: row.ownerId,
                registrationId: row.registrationId ?? scope.registrationId,
                uploadedAt: row.date + 'T12:00:00.000Z',
                metadata: {
                  ...emptyMetadata,
                  title: row.title,
                  category: row.documentType ?? 'file',
                },
                processing: 'manual',
                status: row.documentStatus ?? 'new',
                archived: false,
                favorite: false,
                versions: [],
                activity: [],
              },
            ],
          ]
        : [],
    ),
  );
  for (const row of rows) if (row.companyId === scope.companyId) documents.set(row.id, row);
  return [...documents.values()].sort(
    (a, b) => b.uploadedAt.localeCompare(a.uploadedAt) || b.id.localeCompare(a.id),
  );
}

export function projectDocuments(
  rows: readonly BusinessDocument[],
  legacy: readonly WorkspaceRecord[],
) {
  const origins = new Map(
    legacy.filter((row) => row.kind === 'document').map((row) => [row.id, row.operationId]),
  );
  return rows.map((row): WorkspaceRecord => ({
    id: row.id,
    companyId: row.companyId,
    ownerId: row.ownerId,
    kind: 'document',
    title: row.metadata.title,
    registrationId: row.registrationId,
    archived: row.archived,
    currency: currencyByJurisdiction[row.jurisdiction],
    date: localDate(new Date(row.uploadedAt)),
    documentStatus: row.status,
    documentType: financeDocumentType(row.metadata.category),
    operationId: origins.get(row.id),
    uploadedAt: row.uploadedAt,
  }));
}
